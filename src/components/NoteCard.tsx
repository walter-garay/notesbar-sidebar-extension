import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  GripVertical,
} from 'lucide-react';
import { EditorToolbar } from './EditorToolbar';
import { NoteTagsBar } from './NoteTagsBar';
import type { NoteRow, TagRow } from '../types/database';

interface NoteCardProps {
  note: NoteRow;
  noteTags: TagRow[];
  allTags: TagRow[];
  isActive: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canReorder: boolean;
  onActivate: (noteId: string) => void;
  onDeactivate: (noteId: string) => void;
  onContentChange: (
    noteId: string,
    contentHtml: string,
    plainText: string,
  ) => void;
  onMoveUp: (noteId: string) => void;
  onMoveDown: (noteId: string) => void;
  onToggleArchive: (noteId: string, archive: boolean) => void;
  onAssignTag: (noteId: string, tagId: string) => void;
  onRemoveTag: (noteId: string, tagId: string) => void;
  onCreateAndAssignTag: (noteId: string, name: string) => Promise<TagRow | null>;
}

export function NoteCard({
  note,
  noteTags,
  allTags,
  isActive,
  canMoveUp,
  canMoveDown,
  canReorder,
  onActivate,
  onDeactivate,
  onContentChange,
  onMoveUp,
  onMoveDown,
  onToggleArchive,
  onAssignTag,
  onRemoveTag,
  onCreateAndAssignTag,
}: NoteCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const lastLocalHtmlRef = useRef(note.content_html);
  const [, setSelectionTick] = useState(0);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: note.id,
    disabled: note.is_archived || !canReorder,
  });

  const sortableStyle = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
      Link.configure({
        openOnClick: !isActive,
        autolink: true,
        HTMLAttributes: {
          rel: 'noopener noreferrer nofollow',
          target: '_blank',
        },
      }),
      Placeholder.configure({
        placeholder: 'Escribe una nota...',
      }),
    ],
    content: note.content_html,
    editable: !note.is_archived,
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      const text = ed.getText({ blockSeparator: '\n' }).trim();
      lastLocalHtmlRef.current = html;
      onContentChange(note.id, html, text);
    },
    onSelectionUpdate: () => {
      setSelectionTick((t) => t + 1);
    },
    onFocus: () => {
      if (!isActive && !note.is_archived) {
        onActivate(note.id);
      }
    },
  });

  // Keep editable synced when archiving/unarchiving
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!note.is_archived);
  }, [editor, note.is_archived]);

  // Sync external updates (e.g. initial cache -> server refresh) without breaking cursor
  useEffect(() => {
    if (!editor) return;
    if (
      note.content_html !== lastLocalHtmlRef.current &&
      note.content_html !== editor.getHTML()
    ) {
      lastLocalHtmlRef.current = note.content_html;
      editor.commands.setContent(note.content_html, { emitUpdate: false });
    }
  }, [editor, note.content_html]);

  // Focus editor when card becomes active
  useEffect(() => {
    if (!editor || note.is_archived) return;
    if (isActive && !editor.isFocused) {
      editor.commands.focus('end');
    }
  }, [editor, isActive, note.is_archived]);

  // Deactivate when clicking outside this card
  useEffect(() => {
    if (!isActive) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) {
        onDeactivate(note.id);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [isActive, note.id, onDeactivate]);

  const setCombinedRef = (el: HTMLDivElement | null) => {
    cardRef.current = el;
    setNodeRef(el);
  };

  const iconBtnClass =
    'flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-slate-200/70 hover:text-slate-700 dark:text-[#9aa1b2] dark:hover:bg-[#2f3340] dark:hover:text-[#e6e8ee] disabled:pointer-events-none disabled:opacity-30';

  const cardActionIcons = note.is_archived ? (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100"
    >
      <button
        type="button"
        onClick={() => onToggleArchive(note.id, false)}
        title="Desarchivar"
        aria-label="Desarchivar"
        className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition-colors duration-150 hover:bg-blue-50 hover:text-blue-600 dark:text-slate-400 dark:hover:bg-blue-950/60 dark:hover:text-blue-400"
      >
        <ArchiveRestore className="h-3.5 w-3.5" />
      </button>
    </div>
  ) : isActive || isDragging ? (
    <div
      onClick={(e) => e.stopPropagation()}
      className="flex items-center gap-0.5 animate-soft-pop"
    >
      {canReorder && (
        <>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onMoveUp(note.id)}
            disabled={!canMoveUp}
            title="Subir"
            aria-label="Subir"
            className={iconBtnClass}
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onMoveDown(note.id)}
            disabled={!canMoveDown}
            title="Bajar"
            aria-label="Bajar"
            className={iconBtnClass}
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            {...attributes}
            {...listeners}
            title="Arrastrar para ordenar"
            aria-label="Arrastrar para ordenar"
            className="flex h-6 w-6 touch-none cursor-grab items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-slate-200/70 hover:text-slate-700 active:cursor-grabbing dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </button>
        </>
      )}

      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onToggleArchive(note.id, true)}
        title="Archivar"
        aria-label="Archivar"
        className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-amber-50 hover:text-amber-600 dark:text-slate-500 dark:hover:bg-amber-950/60 dark:hover:text-amber-400"
      >
        <Archive className="h-3.5 w-3.5" />
      </button>
    </div>
  ) : null;

  return (
    <div
      ref={setCombinedRef}
      style={sortableStyle}
      onClick={() => {
        if (!isActive && !note.is_archived) {
          onActivate(note.id);
        }
      }}
      className={`group ${isDragging ? 'relative z-30 opacity-95' : ''}`}
    >
      {/* Top row above the card: formatting tools on left (when active), card move/archive icons on right */}
      <EditorToolbar
        editor={editor}
        showFormatting={isActive && !note.is_archived}
        rightActions={cardActionIcons}
      />

      <div
        className={`notesbar-editor relative rounded-2xl border bg-white px-3.5 py-3 transition-colors transition-shadow duration-200 dark:bg-[#252830] ${
          note.is_archived
            ? 'border-slate-200/70 bg-slate-100/70 text-slate-400 opacity-65 dark:border-[#2e323d] dark:bg-[#20232b] dark:text-[#7c8396]'
            : isDragging
              ? 'border-blue-400 shadow-lg ring-3 ring-blue-500/20 dark:border-[#5b9bff]'
              : isActive
                ? 'border-blue-500 shadow-sm ring-3 ring-blue-500/12 dark:border-[#5b9bff] dark:ring-blue-400/15'
                : 'cursor-text border-slate-200/80 shadow-2xs hover:border-slate-300 hover:shadow-xs dark:border-[#323642] dark:hover:border-[#424857]'
        }`}
      >
        <EditorContent editor={editor} />

        <NoteTagsBar
          noteId={note.id}
          noteTags={noteTags}
          allTags={allTags}
          isActive={isActive}
          isArchived={note.is_archived}
          onAssignTag={onAssignTag}
          onRemoveTag={onRemoveTag}
          onCreateAndAssignTag={onCreateAndAssignTag}
        />
      </div>
    </div>
  );
}
