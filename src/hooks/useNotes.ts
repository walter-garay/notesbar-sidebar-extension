import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { extensionStorage } from '../lib/storage';
import { computeMovedSortOrder } from '../lib/ordering';
import type { NoteRow } from '../types/database';

const PAGE_SIZE = 30;
const AUTOSAVE_DELAY_MS = 1000;

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'offline' | 'error';

interface PendingSave {
  noteId: string;
  contentHtml: string;
  plainText: string;
  sortOrder: number;
  timerId: number;
}

interface OutboxUpsertOp {
  type: 'upsert';
  note: NoteRow;
}

interface OutboxPatchOp {
  type: 'patch';
  noteId: string;
  patch: Partial<
    Pick<
      NoteRow,
      'content_html' | 'plain_text' | 'is_archived' | 'sort_order' | 'updated_at'
    >
  >;
}

type OutboxOp = OutboxUpsertOp | OutboxPatchOp;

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

function getOutboxKey(userId: string): string {
  return `notesbar-outbox-${userId}`;
}

function sortNotesList(list: NoteRow[]): NoteRow[] {
  return [...list].sort((a, b) => {
    if (a.is_archived !== b.is_archived) {
      return a.is_archived ? 1 : -1;
    }
    return b.sort_order - a.sort_order;
  });
}

function isNetworkFailure(error: { message?: string } | null): boolean {
  if (!navigator.onLine) return true;
  if (!error?.message) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('fetch')
  );
}

export function useNotes(
  userId: string,
  searchQuery: string,
  selectedTagIds: string[],
) {
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [creating, setCreating] = useState(false);

  const pendingSavesRef = useRef<Map<string, PendingSave>>(new Map());
  const lastSavedHtmlRef = useRef<Map<string, string>>(new Map());
  const savedResetTimerRef = useRef<number | null>(null);
  const offsetRef = useRef(0);
  const syncingOutboxRef = useRef(false);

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

  const readOutbox = useCallback(async (): Promise<OutboxOp[]> => {
    try {
      const raw = await extensionStorage.getItem(getOutboxKey(userId));
      if (!raw) return [];
      const parsed = JSON.parse(raw) as OutboxOp[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [userId]);

  const writeOutbox = useCallback(
    async (ops: OutboxOp[]) => {
      try {
        if (ops.length === 0) {
          await extensionStorage.removeItem(getOutboxKey(userId));
        } else {
          await extensionStorage.setItem(
            getOutboxKey(userId),
            JSON.stringify(ops),
          );
        }
      } catch {
        // Ignore storage write errors
      }
    },
    [userId],
  );

  const enqueueOutbox = useCallback(
    async (op: OutboxOp) => {
      const existing = await readOutbox();
      const noteId = op.type === 'upsert' ? op.note.id : op.noteId;

      const merged = [...existing];
      const idx = merged.findIndex(
        (item) => (item.type === 'upsert' ? item.note.id : item.noteId) === noteId,
      );

      if (idx >= 0) {
        const prev = merged[idx];
        if (prev.type === 'upsert' && op.type === 'patch') {
          merged[idx] = {
            type: 'upsert',
            note: { ...prev.note, ...op.patch },
          };
        } else if (prev.type === 'patch' && op.type === 'patch') {
          merged[idx] = {
            type: 'patch',
            noteId,
            patch: { ...prev.patch, ...op.patch },
          };
        } else {
          merged[idx] = op;
        }
      } else {
        merged.push(op);
      }

      await writeOutbox(merged);
      setSaveStatus('offline');
    },
    [readOutbox, writeOutbox],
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

  const syncOutbox = useCallback(async (): Promise<boolean> => {
    if (syncingOutboxRef.current || !navigator.onLine) return false;
    syncingOutboxRef.current = true;

    try {
      const ops = await readOutbox();
      if (ops.length === 0) return false;

      setSaveStatus('saving');
      const remaining: OutboxOp[] = [];

      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        if (op.type === 'upsert') {
          const { error } = await supabase
            .from('notesbar_notes')
            .upsert(op.note, { onConflict: 'id' });
          if (error) {
            remaining.push(...ops.slice(i));
            break;
          }
          lastSavedHtmlRef.current.set(op.note.id, op.note.content_html);
        } else {
          const { error } = await supabase
            .from('notesbar_notes')
            .update(op.patch)
            .eq('id', op.noteId);
          if (error) {
            remaining.push(...ops.slice(i));
            break;
          }
          if (typeof op.patch.content_html === 'string') {
            lastSavedHtmlRef.current.set(op.noteId, op.patch.content_html);
          }
        }
      }

      await writeOutbox(remaining);
      if (remaining.length === 0) {
        markSavedBrief();
        return true;
      }
      setSaveStatus('offline');
      return false;
    } finally {
      syncingOutboxRef.current = false;
    }
  }, [markSavedBrief, readOutbox, writeOutbox]);

  const commitSave = useCallback(
    async (pending: PendingSave) => {
      const lastHtml = lastSavedHtmlRef.current.get(pending.noteId);
      if (lastHtml === pending.contentHtml) {
        return;
      }

      const updatedAt = new Date().toISOString();
      const patch = {
        content_html: pending.contentHtml,
        plain_text: pending.plainText,
        sort_order: pending.sortOrder,
        updated_at: updatedAt,
      };

      if (!navigator.onLine) {
        await enqueueOutbox({
          type: 'patch',
          noteId: pending.noteId,
          patch,
        });
        return;
      }

      setSaveStatus('saving');
      const { error } = await supabase
        .from('notesbar_notes')
        .update(patch)
        .eq('id', pending.noteId);

      if (error) {
        if (isNetworkFailure(error)) {
          await enqueueOutbox({
            type: 'patch',
            noteId: pending.noteId,
            patch,
          });
        } else {
          setSaveStatus('error');
        }
        return;
      }

      lastSavedHtmlRef.current.set(pending.noteId, pending.contentHtml);

      if (pendingSavesRef.current.size === 0) {
        markSavedBrief();
      }
    },
    [enqueueOutbox, markSavedBrief],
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
      if (!navigator.onLine) return null;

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
      let hasLocalCache = false;
      if (!isFiltered) {
        try {
          const cached = await extensionStorage.getItem(getCacheKey(userId));
          if (active && cached !== null) {
            const parsed = JSON.parse(cached) as NoteRow[];
            if (Array.isArray(parsed)) {
              for (const n of parsed) {
                lastSavedHtmlRef.current.set(n.id, n.content_html);
              }
              setNotes(parsed);
              hasLocalCache = true;
              setLoading(false);
            }
          }
        } catch {
          // Ignore invalid cache
        }
      } else {
        setLoading(true);
      }

      if (!navigator.onLine) {
        const pendingOps = await readOutbox();
        if (active && pendingOps.length > 0) {
          setSaveStatus('offline');
        }
        if (active) setLoading(false);
        return;
      }

      if (active && (hasLocalCache || !isFiltered)) {
        setSyncingCloud(true);
      }

      try {
        await syncOutbox();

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
      } finally {
        if (active) {
          setLoading(false);
          setSyncingCloud(false);
        }
      }
    }

    void init();

    return () => {
      active = false;
    };
  }, [
    userId,
    isFiltered,
    trimmedQuery,
    tagFilterKey,
    fetchPage,
    persistCache,
    readOutbox,
    syncOutbox,
  ]);

  // Sync outbox automatically when internet comes back
  useEffect(() => {
    const handleOnline = async () => {
      await flushAll();
      const synced = await syncOutbox();
      if (synced) {
        const rows = await fetchPage(0);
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
      }
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [fetchPage, flushAll, isFiltered, persistCache, syncOutbox]);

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
    if (loadingMore || !hasMore || !navigator.onLine) return;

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
      const nowIso = new Date(nowMs).toISOString();
      const localNote: NoteRow = {
        id: crypto.randomUUID(),
        user_id: userId,
        content_html: '',
        plain_text: '',
        is_archived: false,
        sort_order: nowMs,
        created_at: nowIso,
        updated_at: nowIso,
      };

      lastSavedHtmlRef.current.set(localNote.id, localNote.content_html);
      setNotes((prev) => {
        const next = isFiltered
          ? [localNote, ...prev]
          : sortNotesList([localNote, ...prev]);
        offsetRef.current = Math.max(offsetRef.current + 1, next.length);
        persistCache(next);
        return next;
      });

      if (!navigator.onLine) {
        await enqueueOutbox({ type: 'upsert', note: localNote });
        return localNote;
      }

      const { error } = await supabase.from('notesbar_notes').insert({
        id: localNote.id,
        user_id: userId,
        content_html: '',
        plain_text: '',
        is_archived: false,
        sort_order: nowMs,
      });

      if (error) {
        if (isNetworkFailure(error)) {
          await enqueueOutbox({ type: 'upsert', note: localNote });
        } else {
          setSaveStatus('error');
        }
      }

      return localNote;
    } finally {
      setCreating(false);
    }
  }, [creating, enqueueOutbox, isFiltered, persistCache, userId]);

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

      if (!navigator.onLine) {
        await enqueueOutbox({
          type: 'patch',
          noteId,
          patch: { sort_order: computedSortOrder },
        });
        return;
      }

      setSaveStatus('saving');
      const { error } = await supabase
        .from('notesbar_notes')
        .update({ sort_order: computedSortOrder })
        .eq('id', noteId);

      if (error) {
        if (isNetworkFailure(error)) {
          await enqueueOutbox({
            type: 'patch',
            noteId,
            patch: { sort_order: computedSortOrder },
          });
        } else {
          setSaveStatus('error');
        }
        return;
      }
      markSavedBrief();
    },
    [enqueueOutbox, flushNote, markSavedBrief, persistCache],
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

      if (!navigator.onLine) {
        await enqueueOutbox({ type: 'patch', noteId, patch: payload });
        return;
      }

      setSaveStatus('saving');
      const { error } = await supabase
        .from('notesbar_notes')
        .update(payload)
        .eq('id', noteId);

      if (error) {
        if (isNetworkFailure(error)) {
          await enqueueOutbox({ type: 'patch', noteId, patch: payload });
        } else {
          setSaveStatus('error');
        }
        return;
      }
      markSavedBrief();
    },
    [enqueueOutbox, flushNote, markSavedBrief, persistCache, trimmedQuery],
  );

  return {
    notes,
    loading,
    syncingCloud,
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
