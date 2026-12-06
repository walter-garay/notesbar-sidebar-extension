import { useState, type FormEvent, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import {
  Bold,
  Check,
  Italic,
  Link2,
  List,
  ListTodo,
  Quote,
  Unlink,
} from 'lucide-react';

interface EditorToolbarProps {
  editor: Editor | null;
  showFormatting: boolean;
  rightActions?: ReactNode;
}

export function EditorToolbar({
  editor,
  showFormatting,
  rightActions,
}: EditorToolbarProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  const hasSelection = editor ? !editor.state.selection.empty : false;
  const isInLink = editor ? editor.isActive('link') : false;
  const canUseLink = Boolean(editor && (hasSelection || isInLink));

  const openLinkInput = () => {
    if (!editor || !canUseLink) return;
    const previousUrl = (editor.getAttributes('link').href as string) ?? '';
    setLinkUrl(previousUrl);
    setLinkOpen((prev) => !prev);
  };

  const applyLink = (e: FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setLinkOpen(false);
      return;
    }

    const normalized = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;

    editor
      .chain()
      .focus()
      .extendMarkRange('link')
      .setLink({ href: normalized })
      .run();
    setLinkOpen(false);
  };

  const removeLink = () => {
    if (!editor) return;
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    setLinkUrl('');
    setLinkOpen(false);
  };

  const handleToggleBulletList = () => {
    if (!editor) return;
    if (editor.isActive('taskList')) {
      editor.chain().focus().liftListItem('taskItem').toggleBulletList().run();
    } else {
      editor.chain().focus().toggleBulletList().run();
    }
  };

  const handleToggleTaskList = () => {
    if (!editor) return;
    if (editor.isActive('bulletList')) {
      editor.chain().focus().liftListItem('listItem').toggleTaskList().run();
    } else {
      editor.chain().focus().toggleTaskList().run();
    }
  };

  const btnClass = (active: boolean) =>
    `flex h-7 w-7 items-center justify-center rounded-lg transition-all duration-150 ${
      active
        ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-[#7ab0ff]'
        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-[#9aa1b2] dark:hover:bg-[#2f3340] dark:hover:text-[#e6e8ee]'
    }`;

  if (!showFormatting && !rightActions) {
    return null;
  }

  return (
    <div className="mb-1">
      <div className="flex min-h-7 items-center justify-between gap-2 px-0.5">
        {showFormatting && editor ? (
          <div className="flex items-center gap-0.5 animate-soft-pop">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.chain().focus().toggleBold().run()}
              aria-label="Negrita"
              title="Negrita"
              className={btnClass(editor.isActive('bold'))}
            >
              <Bold className="h-3.5 w-3.5" strokeWidth={2.3} />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              aria-label="Cursiva"
              title="Cursiva"
              className={btnClass(editor.isActive('italic'))}
            >
              <Italic className="h-3.5 w-3.5" strokeWidth={2.2} />
            </button>

            <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleToggleBulletList}
              aria-label="Lista con viñetas"
              title="Lista con viñetas"
              className={btnClass(editor.isActive('bulletList'))}
            >
              <List className="h-3.5 w-3.5" strokeWidth={2.1} />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleToggleTaskList}
              aria-label="Lista de tareas"
              title="Lista de tareas"
              className={btnClass(editor.isActive('taskList'))}
            >
              <ListTodo className="h-3.5 w-3.5" strokeWidth={2.1} />
            </button>

            <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              aria-label="Cita"
              title="Cita"
              className={btnClass(editor.isActive('blockquote'))}
            >
              <Quote className="h-3.5 w-3.5" strokeWidth={2.1} />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={openLinkInput}
              disabled={!canUseLink}
              aria-label="Enlace"
              title={
                canUseLink
                  ? 'Enlace'
                  : 'Selecciona texto para añadir un enlace'
              }
              className={`${btnClass(isInLink || linkOpen)} disabled:pointer-events-none disabled:opacity-35`}
            >
              <Link2 className="h-3.5 w-3.5" strokeWidth={2.1} />
            </button>
          </div>
        ) : (
          <div />
        )}

        {rightActions}
      </div>

      {showFormatting && editor && linkOpen && (
        <form
          onSubmit={applyLink}
          className="mt-1.5 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-xs animate-soft-pop dark:border-[#363b48] dark:bg-[#252830]"
        >
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="Pega o escribe un enlace..."
            autoFocus
            className="min-w-0 flex-1 bg-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none dark:text-[#e6e8ee] dark:placeholder:text-[#7c8396]"
          />
          {isInLink && (
            <button
              type="button"
              onClick={removeLink}
              title="Quitar enlace"
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
            >
              <Unlink className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="submit"
            title="Aplicar enlace"
            className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-600 text-white transition-colors hover:bg-blue-700"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
        </form>
      )}
    </div>
  );
}
