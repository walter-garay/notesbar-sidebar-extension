import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  Check,
  CloudOff,
  Loader2,
  LogOut,
  Moon,
  Plus,
  Search,
  StickyNote,
  Sun,
  X,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { useNotes, type SaveStatus } from '../hooks/useNotes';
import { useTags } from '../hooks/useTags';
import { NoteCard } from './NoteCard';
import { SearchFilterBar } from './SearchFilterBar';

interface SidebarShellProps {
  user: User;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => Promise<void>;
}

function SaveBadge({
  status,
  syncingCloud,
}: {
  status: SaveStatus;
  syncingCloud: boolean;
}) {
  if (syncingCloud) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-blue-500 dark:text-blue-400 animate-fade-in">
        <Loader2 className="h-3 w-3 animate-spin" />
        <span className="truncate">Sincronizando con la nube</span>
      </span>
    );
  }

  if (status === 'idle') return null;

  if (status === 'saving') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 animate-fade-in">
        <Loader2 className="h-3 w-3 animate-spin" />
        <span>Guardando</span>
      </span>
    );
  }

  if (status === 'saved') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 animate-fade-in">
        <Check className="h-3 w-3" />
        <span>Guardado</span>
      </span>
    );
  }

  if (status === 'offline') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 animate-fade-in">
        <CloudOff className="h-3 w-3" />
        <span>Sin conexión</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-rose-500 animate-fade-in">
      <CloudOff className="h-3 w-3" />
      <span>Error al guardar</span>
    </span>
  );
}

export function SidebarShell({
  user,
  dark,
  onToggleTheme,
  onSignOut,
}: SidebarShellProps) {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const {
    notes,
    loading,
    syncingCloud,
    loadingMore,
    hasMore,
    saveStatus,
    creating,
    isFiltered,
    isSearchingText,
    createNote,
    updateNoteContent,
    reorderNote,
    toggleArchive,
    flushNote,
    flushAll,
    loadMore,
  } = useNotes(user.id, debouncedQuery, selectedTagIds);

  const {
    tags,
    fetchTagsForNotes,
    assignTagToNote,
    removeTagFromNote,
    createAndAssignTag,
    getTagsForNote,
  } = useTags(user.id);

  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const fetchedTagNotesRef = useRef<Set<string>>(new Set());

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
  );

  // Fetch tags for newly loaded notes
  useEffect(() => {
    const missingIds = notes
      .map((n) => n.id)
      .filter((id) => !fetchedTagNotesRef.current.has(id));

    if (missingIds.length === 0) return;

    for (const id of missingIds) {
      fetchedTagNotesRef.current.add(id);
    }
    void fetchTagsForNotes(missingIds);
  }, [notes, fetchTagsForNotes]);

  const handleToggleFilterTag = useCallback((tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId],
    );
  }, []);

  const handleClearFilterTags = useCallback(() => {
    setSelectedTagIds([]);
  }, []);

  const activeNotes = isSearchingText
    ? notes
    : notes.filter((n) => !n.is_archived);
  const archivedNotes = isSearchingText
    ? []
    : notes.filter((n) => n.is_archived);

  const handleActivate = useCallback(
    (noteId: string) => {
      if (activeNoteId && activeNoteId !== noteId) {
        void flushNote(activeNoteId);
      }
      setActiveNoteId(noteId);
    },
    [activeNoteId, flushNote],
  );

  const handleDeactivate = useCallback(
    (noteId: string) => {
      void flushNote(noteId);
      setActiveNoteId((current) => (current === noteId ? null : current));
    },
    [flushNote],
  );

  const handleCreateNote = async () => {
    if (activeNoteId) {
      await flushNote(activeNoteId);
    }
    const created = await createNote();
    if (created) {
      setActiveNoteId(created.id);
    }
  };

  const handleMoveUp = useCallback(
    (noteId: string) => {
      const idx = activeNotes.findIndex((n) => n.id === noteId);
      if (idx > 0) {
        void reorderNote(noteId, idx - 1);
      }
    },
    [activeNotes, reorderNote],
  );

  const handleMoveDown = useCallback(
    (noteId: string) => {
      const idx = activeNotes.findIndex((n) => n.id === noteId);
      if (idx >= 0 && idx < activeNotes.length - 1) {
        void reorderNote(noteId, idx + 1);
      }
    },
    [activeNotes, reorderNote],
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const toIndex = activeNotes.findIndex((n) => n.id === String(over.id));
      if (toIndex !== -1) {
        void reorderNote(String(active.id), toIndex);
      }
    },
    [activeNotes, reorderNote],
  );

  const handleToggleArchive = useCallback(
    (noteId: string, archive: boolean) => {
      if (archive && activeNoteId === noteId) {
        setActiveNoteId(null);
      }
      void toggleArchive(noteId, archive);
    },
    [activeNoteId, toggleArchive],
  );

  const handleClosePanel = async () => {
    await flushAll();
    window.close();
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await flushAll();
      await onSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  // Infinite scroll (30 notes at a time)
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      { rootMargin: '140px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadMore]);

  return (
    <div className="flex h-full flex-col bg-[#f8f9fb] animate-fade-in dark:bg-[#1c1e24]">
      {/* Sticky minimalist header: X + count on left, theme + Nueva nota on right */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/70 bg-[#f8f9fb]/90 px-3.5 py-2.5 backdrop-blur-md dark:border-[#2e323d] dark:bg-[#1c1e24]/90">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClosePanel}
            title="Cerrar panel"
            aria-label="Cerrar panel"
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition-all duration-200 hover:bg-slate-200/60 hover:text-slate-700 active:scale-95 dark:text-[#9aa1b2] dark:hover:bg-[#2b2f3a] dark:hover:text-[#e6e8ee]"
          >
            <X className="h-4 w-4" />
          </button>

          <span
            title={`${notes.length} ${notes.length === 1 ? 'nota' : 'notas'}`}
            className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-200/80 px-2 text-[11px] font-medium text-slate-600 dark:bg-[#2b2f3a] dark:text-[#c5cad6]"
          >
            {notes.length}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleTheme}
            title={dark ? 'Modo claro' : 'Modo oscuro'}
            aria-label={dark ? 'Modo claro' : 'Modo oscuro'}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-slate-400 transition-all duration-200 hover:bg-slate-200/60 hover:text-slate-700 active:scale-95 dark:text-[#9aa1b2] dark:hover:bg-[#2b2f3a] dark:hover:text-[#e6e8ee]"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={handleCreateNote}
            disabled={creating}
            className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition-all duration-200 hover:bg-blue-700 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
            )}
            <span>Nueva nota</span>
          </button>
        </div>
      </header>

      {/* Search & tag multiselect bar */}
      <SearchFilterBar
        query={searchInput}
        onQueryChange={setSearchInput}
        tags={tags}
        selectedTagIds={selectedTagIds}
        onToggleTag={handleToggleFilterTag}
        onClearTags={handleClearFilterTags}
      />

      {/* Dedicated non-overlapping status strip for cloud sync / autosave */}
      {(syncingCloud || saveStatus !== 'idle') && (
        <div className="flex items-center justify-center border-b border-slate-200/50 bg-white/70 px-3.5 py-1 dark:border-[#2e323d] dark:bg-[#23262f]/80">
          <SaveBadge status={saveStatus} syncingCloud={syncingCloud} />
        </div>
      )}

      {/* Main scrollable notes column */}
      <main className="flex-1 overflow-y-auto px-3.5 py-3.5">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-blue-500" />
          </div>
        ) : notes.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <div className="max-w-[240px] animate-fade-slide-up">
              <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-slate-400 shadow-xs dark:border-[#323642] dark:bg-[#252830] dark:text-[#9aa1b2]">
                {isFiltered ? (
                  <Search className="h-5 w-5" strokeWidth={1.8} />
                ) : (
                  <StickyNote className="h-5 w-5" strokeWidth={1.8} />
                )}
              </div>
              <h2 className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {isFiltered ? 'Sin coincidencias' : 'Aún no tienes notas'}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {isFiltered
                  ? 'Prueba con otra palabra o quita algún filtro.'
                  : 'Crea tu primera nota arriba y empieza a escribir.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={activeNotes.map((n) => n.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2.5">
                  {activeNotes.map((note, index) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      noteTags={getTagsForNote(note.id)}
                      allTags={tags}
                      isActive={activeNoteId === note.id}
                      canMoveUp={index > 0}
                      canMoveDown={index < activeNotes.length - 1}
                      canReorder={!isFiltered}
                      onActivate={handleActivate}
                      onDeactivate={handleDeactivate}
                      onContentChange={updateNoteContent}
                      onMoveUp={handleMoveUp}
                      onMoveDown={handleMoveDown}
                      onToggleArchive={handleToggleArchive}
                      onAssignTag={assignTagToNote}
                      onRemoveTag={removeTagFromNote}
                      onCreateAndAssignTag={createAndAssignTag}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>

            {archivedNotes.length > 0 && (
              <div className="pt-2">
                <p className="mb-2 px-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  Notas archivadas
                </p>
                <div className="space-y-2">
                  {archivedNotes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      noteTags={getTagsForNote(note.id)}
                      allTags={tags}
                      isActive={false}
                      canMoveUp={false}
                      canMoveDown={false}
                      canReorder={false}
                      onActivate={handleActivate}
                      onDeactivate={handleDeactivate}
                      onContentChange={updateNoteContent}
                      onMoveUp={handleMoveUp}
                      onMoveDown={handleMoveDown}
                      onToggleArchive={handleToggleArchive}
                      onAssignTag={assignTagToNote}
                      onRemoveTag={removeTagFromNote}
                      onCreateAndAssignTag={createAndAssignTag}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Infinite scroll sentinel */}
            <div ref={sentinelRef} className="h-4" />

            {loadingMore && (
              <div className="flex justify-center py-2">
                <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
              </div>
            )}
          </div>
        )}
      </main>

      {/* Subtle footer with email & sign out */}
      <footer className="flex items-center justify-between border-t border-slate-200/60 px-4 py-2 text-[11px] text-slate-400 dark:border-[#2e323d] dark:text-[#9aa1b2]">
        <span className="truncate">{user.email}</span>
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          title="Cerrar sesión"
          aria-label="Cerrar sesión"
          className="ml-2 inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-700 disabled:opacity-50 dark:text-[#9aa1b2] dark:hover:bg-[#2b2f3a] dark:hover:text-[#e6e8ee]"
        >
          <LogOut className="h-3 w-3" />
          <span>Salir</span>
        </button>
      </footer>
    </div>
  );
}
