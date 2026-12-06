import { useState, type FormEvent } from 'react';
import { Plus, Tag, X } from 'lucide-react';
import type { TagRow } from '../types/database';

interface NoteTagsBarProps {
  noteId: string;
  noteTags: TagRow[];
  allTags: TagRow[];
  isActive: boolean;
  isArchived: boolean;
  onAssignTag: (noteId: string, tagId: string) => void;
  onRemoveTag: (noteId: string, tagId: string) => void;
  onCreateAndAssignTag: (noteId: string, name: string) => Promise<TagRow | null>;
}

export function NoteTagsBar({
  noteId,
  noteTags,
  allTags,
  isActive,
  isArchived,
  onAssignTag,
  onRemoveTag,
  onCreateAndAssignTag,
}: NoteTagsBarProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [creating, setCreating] = useState(false);

  if (noteTags.length === 0 && (!isActive || isArchived)) {
    return null;
  }

  const assignedIds = new Set(noteTags.map((t) => t.id));
  const availableTags = allTags.filter(
    (t) =>
      !assignedIds.has(t.id) &&
      t.name.toLowerCase().includes(newTagName.trim().toLowerCase()),
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newTagName.trim();
    if (!trimmed || creating) return;

    setCreating(true);
    try {
      await onCreateAndAssignTag(noteId, trimmed);
      setNewTagName('');
      setPickerOpen(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="mt-2.5 flex flex-wrap items-center gap-1.5"
    >
      {noteTags.map((tag) => (
        <span
          key={tag.id}
          className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors dark:bg-[#2f3340] dark:text-[#c5cad6]"
        >
          <span>{tag.name}</span>
          {isActive && !isArchived && (
            <button
              type="button"
              onClick={() => onRemoveTag(noteId, tag.id)}
              aria-label={`Quitar ${tag.name}`}
              className="rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-[#3e4354] dark:hover:text-[#e6e8ee]"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          )}
        </span>
      ))}

      {isActive && !isArchived && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setPickerOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[11px] text-slate-500 transition-colors hover:border-blue-400 hover:bg-blue-50/60 hover:text-blue-600 dark:border-[#3e4354] dark:text-[#9aa1b2] dark:hover:border-[#5b9bff] dark:hover:bg-blue-500/10 dark:hover:text-[#7ab0ff]"
          >
            <Plus className="h-2.5 w-2.5" />
            <span>Etiqueta</span>
          </button>

          {pickerOpen && (
            <div className="animate-soft-pop absolute bottom-full left-0 z-40 mb-1.5 w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-md dark:border-[#363b48] dark:bg-[#252830]">
              <form onSubmit={handleSubmit} className="flex items-center gap-1">
                <Tag className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <input
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="Nueva o buscar..."
                  autoFocus
                  className="min-w-0 flex-1 bg-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none dark:text-[#e6e8ee] dark:placeholder:text-[#7c8396]"
                />
                {newTagName.trim() && (
                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-md bg-blue-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    Añadir
                  </button>
                )}
              </form>

              {availableTags.length > 0 && (
                <div className="mt-1.5 max-h-32 space-y-0.5 overflow-y-auto border-t border-slate-100 pt-1.5 dark:border-[#323642]">
                  {availableTags.map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => {
                        onAssignTag(noteId, tag.id);
                        setPickerOpen(false);
                        setNewTagName('');
                      }}
                      className="flex w-full items-center rounded-lg px-2 py-1 text-left text-xs text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#c5cad6] dark:hover:bg-[#2f3340] dark:hover:text-[#e6e8ee]"
                    >
                      {tag.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
