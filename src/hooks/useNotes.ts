import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { extensionStorage } from '../lib/storage';
import { computeMovedSortOrder } from '../lib/ordering';
import type { NoteRow } from '../types/database';

const PAGE_SIZE = 30;
const AUTOSAVE_DELAY_MS = 1000;

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

interface PendingSave {
  noteId: string;
  contentHtml: string;
  plainText: string;
  sortOrder: number;
  timerId: number;
}

interface SearchRpcRow {
  id: string;
  content_html: string;
  plain_text: string;
  is_archived: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  relevance: number;
}

function getCacheKey(userId: string): string {
  return `notesbar-cache-${userId}`;
}

function sortNotesList(list: NoteRow[]): NoteRow[] {
  return [...list].sort((a, b) => {
    if (a.is_archived !== b.is_archived) {
      return a.is_archived ? 1 : -1;
    }
    return b.sort_order - a.sort_order;
  });
}

export function useNotes(
  userId: string,
  searchQuery: string,
  selectedTagIds: string[],
) {
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [creating, setCreating] = useState(false);

  const pendingSavesRef = useRef<Map<string, PendingSave>>(new Map());
  const lastSavedHtmlRef = useRef<Map<string, string>>(new Map());
  const savedResetTimerRef = useRef<number | null>(null);
  const offsetRef = useRef(0);

  const trimmedQuery = searchQuery.trim();
  const isFiltered = trimmedQuery.length > 0 || selectedTagIds.length > 0;
  const tagFilterKey = selectedTagIds.join(',');

  const persistCache = useCallback(
    (nextNotes: NoteRow[]) => {
      if (isFiltered) return;
      const topSlice = nextNotes.slice(0, PAGE_SIZE);
      Promise.resolve(
        extensionStorage.setItem(getCacheKey(userId), JSON.stringify(topSlice)),
      ).catch(() => {
        // Ignore cache write failures
      });
    },
    [isFiltered, userId],
  );

  const markSavedBrief = useCallback(() => {
    setSaveStatus('saved');
    if (savedResetTimerRef.current !== null) {
      window.clearTimeout(savedResetTimerRef.current);
    }
    savedResetTimerRef.current = window.setTimeout(() => {
      setSaveStatus((current) => (current === 'saved' ? 'idle' : current));
    }, 1800);
  }, []);

  const commitSave = useCallback(
    async (pending: PendingSave) => {
      const lastHtml = lastSavedHtmlRef.current.get(pending.noteId);
      if (lastHtml === pending.contentHtml) {
        return;
      }

      setSaveStatus('saving');
      const updatedAt = new Date().toISOString();

      const { error } = await supabase
        .from('notesbar_notes')
        .update({
          content_html: pending.contentHtml,
          plain_text: pending.plainText,
          sort_order: pending.sortOrder,
          updated_at: updatedAt,
        })
        .eq('id', pending.noteId);

      if (error) {
        setSaveStatus('error');
        return;
      }

      lastSavedHtmlRef.current.set(pending.noteId, pending.contentHtml);

      if (pendingSavesRef.current.size === 0) {
        markSavedBrief();
      }
    },
    [markSavedBrief],
  );

  const flushNote = useCallback(
    async (noteId: string) => {
      const pending = pendingSavesRef.current.get(noteId);
      if (!pending) return;

      window.clearTimeout(pending.timerId);
      pendingSavesRef.current.delete(noteId);
      await commitSave(pending);
    },
    [commitSave],
  );

  const flushAll = useCallback(async () => {
    const entries = Array.from(pendingSavesRef.current.values());
    if (entries.length === 0) return;

    for (const pending of entries) {
      window.clearTimeout(pending.timerId);
      pendingSavesRef.current.delete(pending.noteId);
    }

    await Promise.all(entries.map((pending) => commitSave(pending)));
  }, [commitSave]);

  const fetchPage = useCallback(
    async (offset: number): Promise<NoteRow[] | null> => {
      if (isFiltered) {
        const { data, error } = await supabase.rpc('notesbar_search_notes', {
          p_query: trimmedQuery,
          p_tag_ids: selectedTagIds.length > 0 ? selectedTagIds : null,
          p_limit: PAGE_SIZE,
          p_offset: offset,
        });

        if (error || !data) return null;
        return (data as SearchRpcRow[]).map((row) => ({
          id: row.id,
          user_id: userId,
          content_html: row.content_html,
          plain_text: row.plain_text,
          is_archived: row.is_archived,
          sort_order: row.sort_order,
          created_at: row.created_at,
          updated_at: row.updated_at,
        }));
      }

      const { data, error } = await supabase
        .from('notesbar_notes')
        .select(
          'id, user_id, content_html, plain_text, is_archived, sort_order, created_at, updated_at',
        )
        .order('is_archived', { ascending: true })
        .order('sort_order', { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      if (error || !data) return null;
      return data as NoteRow[];
    },
    [isFiltered, selectedTagIds, trimmedQuery, userId],
  );

  // Load page 0 when userId or filters change
  useEffect(() => {
    let active = true;
    offsetRef.current = 0;

    async function init() {
      if (!isFiltered) {
        try {
          const cached = await extensionStorage.getItem(getCacheKey(userId));
          if (active && cached) {
            const parsed = JSON.parse(cached) as NoteRow[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              for (const n of parsed) {
                lastSavedHtmlRef.current.set(n.id, n.content_html);
              }
              setNotes(parsed);
              setLoading(false);
            }
          }
        } catch {
          // Ignore invalid cache
        }
      } else {
        setLoading(true);
      }

      const rows = await fetchPage(0);
      if (!active) return;

      if (rows) {
        for (const n of rows) {
          lastSavedHtmlRef.current.set(n.id, n.content_html);
        }
        setNotes(rows);
        offsetRef.current = rows.length;
        setHasMore(rows.length === PAGE_SIZE);
        if (!isFiltered) {
          persistCache(rows);
        }
      }
      setLoading(false);
    }

    void init();

    return () => {
      active = false;
    };
  }, [userId, isFiltered, trimmedQuery, tagFilterKey, fetchPage, persistCache]);

  // Flush pending edits when side panel hides or closes
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushAll();
      }
    };
    const handlePageHide = () => {
      void flushAll();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      if (savedResetTimerRef.current !== null) {
        window.clearTimeout(savedResetTimerRef.current);
      }
    };
  }, [flushAll]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;

    setLoadingMore(true);
    const from = offsetRef.current;
    const rows = await fetchPage(from);

    if (rows) {
      for (const n of rows) {
        lastSavedHtmlRef.current.set(n.id, n.content_html);
      }
      setNotes((prev) => {
        const existingIds = new Set(prev.map((n) => n.id));
        const uniqueNew = rows.filter((n) => !existingIds.has(n.id));
        return [...prev, ...uniqueNew];
      });
      offsetRef.current = from + rows.length;
      setHasMore(rows.length === PAGE_SIZE);
    }

    setLoadingMore(false);
  }, [fetchPage, hasMore, loadingMore]);

  const createNote = useCallback(async (): Promise<NoteRow | null> => {
    if (creating) return null;
    setCreating(true);

    try {
      const nowMs = Date.now();
      const { data, error } = await supabase
        .from('notesbar_notes')
        .insert({
          user_id: userId,
          content_html: '',
          plain_text: '',
          is_archived: false,
          sort_order: nowMs,
        })
        .select(
          'id, user_id, content_html, plain_text, is_archived, sort_order, created_at, updated_at',
        )
        .single();

      if (error || !data) {
        setSaveStatus('error');
        return null;
      }

      const created = data as NoteRow;
      lastSavedHtmlRef.current.set(created.id, created.content_html);

      setNotes((prev) => {
        const next = isFiltered
          ? [created, ...prev]
          : sortNotesList([created, ...prev]);
        offsetRef.current = Math.max(offsetRef.current + 1, next.length);
        persistCache(next);
        return next;
      });

      return created;
    } finally {
      setCreating(false);
    }
  }, [creating, isFiltered, persistCache, userId]);

  const updateNoteContent = useCallback(
    (noteId: string, contentHtml: string, plainText: string) => {
      const lastSaved = lastSavedHtmlRef.current.get(noteId);
      if (lastSaved === contentHtml && !pendingSavesRef.current.has(noteId)) {
        return;
      }

      const nextSortOrder = Date.now();
      const nowIso = new Date().toISOString();

      setNotes((prev) => {
        const updated = prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                content_html: contentHtml,
                plain_text: plainText,
                sort_order: nextSortOrder,
                updated_at: nowIso,
              }
            : n,
        );
        // Preserve relevance order while actively searching by text
        const next = trimmedQuery.length > 0 ? updated : sortNotesList(updated);
        persistCache(next);
        return next;
      });

      const existing = pendingSavesRef.current.get(noteId);
      if (existing) {
        window.clearTimeout(existing.timerId);
      }

      const timerId = window.setTimeout(() => {
        pendingSavesRef.current.delete(noteId);
        void commitSave({
          noteId,
          contentHtml,
          plainText,
          sortOrder: nextSortOrder,
          timerId,
        });
      }, AUTOSAVE_DELAY_MS);

      pendingSavesRef.current.set(noteId, {
        noteId,
        contentHtml,
        plainText,
        sortOrder: nextSortOrder,
        timerId,
      });
    },
    [commitSave, persistCache, trimmedQuery],
  );

  const reorderNote = useCallback(
    async (noteId: string, toIndex: number) => {
      await flushNote(noteId);

      let computedSortOrder: number | null = null;

      setNotes((prev) => {
        const active = prev.filter((n) => !n.is_archived);
        const archived = prev.filter((n) => n.is_archived);
        const fromIndex = active.findIndex((n) => n.id === noteId);
        const nextSort = computeMovedSortOrder(active, fromIndex, toIndex);
        if (nextSort === null) return prev;

        computedSortOrder = nextSort;
        const updatedActive = active.map((n) =>
          n.id === noteId ? { ...n, sort_order: nextSort } : n,
        );
        const next = sortNotesList([...updatedActive, ...archived]);
        persistCache(next);
        return next;
      });

      if (computedSortOrder === null) return;

      setSaveStatus('saving');
      const { error } = await supabase
        .from('notesbar_notes')
        .update({
          sort_order: computedSortOrder,
        })
        .eq('id', noteId);

      if (error) {
        setSaveStatus('error');
        return;
      }
      markSavedBrief();
    },
    [flushNote, markSavedBrief, persistCache],
  );

  const toggleArchive = useCallback(
    async (noteId: string, archive: boolean) => {
      await flushNote(noteId);

      const nextSortOrder = archive ? undefined : Date.now();
      const nowIso = new Date().toISOString();

      setNotes((prev) => {
        const updated = prev.map((n) =>
          n.id === noteId
            ? {
                ...n,
                is_archived: archive,
                sort_order: nextSortOrder ?? n.sort_order,
                updated_at: nowIso,
              }
            : n,
        );
        const next =
          trimmedQuery.length > 0 ? updated : sortNotesList(updated);
        persistCache(next);
        return next;
      });

      setSaveStatus('saving');
      const payload: {
        is_archived: boolean;
        updated_at: string;
        sort_order?: number;
      } = {
        is_archived: archive,
        updated_at: nowIso,
      };
      if (nextSortOrder !== undefined) {
        payload.sort_order = nextSortOrder;
      }

      const { error } = await supabase
        .from('notesbar_notes')
        .update(payload)
        .eq('id', noteId);

      if (error) {
        setSaveStatus('error');
        return;
      }
      markSavedBrief();
    },
    [flushNote, markSavedBrief, persistCache, trimmedQuery],
  );

  return {
    notes,
    loading,
    loadingMore,
    hasMore,
    saveStatus,
    creating,
    isFiltered,
    isSearchingText: trimmedQuery.length > 0,
    createNote,
    updateNoteContent,
    reorderNote,
    toggleArchive,
    flushNote,
    flushAll,
    loadMore,
  };
}
