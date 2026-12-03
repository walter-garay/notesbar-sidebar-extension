import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { NoteTagRow, TagRow } from '../types/database';

export function useTags(userId: string) {
  const [tags, setTags] = useState<TagRow[]>([]);
  const [noteTagMap, setNoteTagMap] = useState<Record<string, string[]>>({});

  // Load all user tags once
  useEffect(() => {
    let active = true;

    async function loadTags() {
      const { data, error } = await supabase
        .from('notesbar_tags')
        .select('id, user_id, name, created_at')
        .order('name', { ascending: true });

      if (active && !error && data) {
        setTags(data as TagRow[]);
      }
    }

    void loadTags();
    return () => {
      active = false;
    };
  }, [userId]);

  // Fetch tag associations for a batch of note IDs
  const fetchTagsForNotes = useCallback(async (noteIds: string[]) => {
    if (noteIds.length === 0) return;

    const { data, error } = await supabase
      .from('notesbar_note_tags')
      .select('note_id, tag_id')
      .in('note_id', noteIds);

    if (error || !data) return;

    const rows = data as NoteTagRow[];
    setNoteTagMap((prev) => {
      const next = { ...prev };
      for (const id of noteIds) {
        next[id] = [];
      }
      for (const row of rows) {
        if (!next[row.note_id]) {
          next[row.note_id] = [];
        }
        if (!next[row.note_id].includes(row.tag_id)) {
          next[row.note_id].push(row.tag_id);
        }
      }
      return next;
    });
  }, []);

  const assignTagToNote = useCallback(
    async (noteId: string, tagId: string) => {
      setNoteTagMap((prev) => {
        const current = prev[noteId] ?? [];
        if (current.includes(tagId)) return prev;
        return { ...prev, [noteId]: [...current, tagId] };
      });

      const { error } = await supabase
        .from('notesbar_note_tags')
        .insert({ note_id: noteId, tag_id: tagId });

      if (error && error.code !== '23505') {
        setNoteTagMap((prev) => ({
          ...prev,
          [noteId]: (prev[noteId] ?? []).filter((id) => id !== tagId),
        }));
      }
    },
    [],
  );

  const removeTagFromNote = useCallback(
    async (noteId: string, tagId: string) => {
      setNoteTagMap((prev) => ({
        ...prev,
        [noteId]: (prev[noteId] ?? []).filter((id) => id !== tagId),
      }));

      await supabase
        .from('notesbar_note_tags')
        .delete()
        .eq('note_id', noteId)
        .eq('tag_id', tagId);
    },
    [],
  );

  const createAndAssignTag = useCallback(
    async (noteId: string, rawName: string): Promise<TagRow | null> => {
      const cleanName = rawName.trim().replace(/\s+/g, ' ');
      if (!cleanName) return null;

      const existing = tags.find(
        (t) => t.name.toLowerCase() === cleanName.toLowerCase(),
      );
      if (existing) {
        await assignTagToNote(noteId, existing.id);
        return existing;
      }

      const { data, error } = await supabase
        .from('notesbar_tags')
        .insert({ user_id: userId, name: cleanName })
        .select('id, user_id, name, created_at')
        .single();

      if (error || !data) {
        return null;
      }

      const created = data as TagRow;
      setTags((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
      );
      await assignTagToNote(noteId, created.id);
      return created;
    },
    [assignTagToNote, tags, userId],
  );

  const getTagsForNote = useCallback(
    (noteId: string): TagRow[] => {
      const ids = noteTagMap[noteId] ?? [];
      if (ids.length === 0) return [];
      const tagById = new Map(tags.map((t) => [t.id, t]));
      return ids
        .map((id) => tagById.get(id))
        .filter((t): t is TagRow => Boolean(t));
    },
    [noteTagMap, tags],
  );

  return {
    tags,
    noteTagMap,
    fetchTagsForNotes,
    assignTagToNote,
    removeTagFromNote,
    createAndAssignTag,
    getTagsForNote,
  };
}
