import { useEffect, useRef, useState } from 'react';
import { Check, Search, Tag, X } from 'lucide-react';
import type { TagRow } from '../types/database';

interface SearchFilterBarProps {
  query: string;
  onQueryChange: (value: string) => void;
  tags: TagRow[];
  selectedTagIds: string[];
  onToggleTag: (tagId: string) => void;
  onClearTags: () => void;
}

export function SearchFilterBar({
  query,
  onQueryChange,
  tags,
  selectedTagIds,
  onToggleTag,
  onClearTags,
}: SearchFilterBarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dropdownOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [dropdownOpen]);

  const selectedTags = tags.filter((t) => selectedTagIds.includes(t.id));

  return (
    <div className="relative z-30 border-b border-slate-200/60 bg-[#f8f9fb]/90 px-3.5 py-2 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/90">
      <div className="flex items-center gap-1.5">
        {/* Small search input */}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Buscar notas..."
            className="w-full rounded-xl border border-slate-200/90 bg-white py-1.5 pr-7 pl-8 text-xs text-slate-700 placeholder:text-slate-400 transition-all duration-150 focus:border-blue-500 focus:ring-3 focus:ring-blue-500/12 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:placeholder:text-slate-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="Limpiar búsqueda"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Multiselect tag filter */}
        <div ref={dropdownRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all duration-150 ${
              selectedTagIds.length > 0
                ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                : 'border-slate-200/90 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white'
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            <span>Etiquetas</span>
            {selectedTagIds.length > 0 && (
              <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold text-white">
                {selectedTagIds.length}
              </span>
            )}
          </button>

          {dropdownOpen && (
            <div className="animate-soft-pop absolute top-full right-0 z-50 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              <div className="mb-1 flex items-center justify-between px-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Filtrar por etiqueta
                </span>
                {selectedTagIds.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearTags}
                    className="text-[11px] font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                  >
                    Limpiar
                  </button>
                )}
              </div>

              {tags.length === 0 ? (
                <p className="px-1 py-2 text-xs text-slate-400">
                  Aún no hay etiquetas.
                </p>
              ) : (
                <div className="max-h-44 space-y-0.5 overflow-y-auto">
                  {tags.map((tag) => {
                    const checked = selectedTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() => onToggleTag(tag.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                          checked
                            ? 'bg-blue-50 font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">{tag.name}</span>
                        {checked && (
                          <Check className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Selected tag pills strip */}
      {selectedTags.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {selectedTags.map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => onToggleTag(tag.id)}
              className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 transition-colors hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60"
            >
              <span>{tag.name}</span>
              <X className="h-2.5 w-2.5" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
