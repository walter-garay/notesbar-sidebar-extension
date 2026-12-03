import { useState, type FormEvent } from 'react';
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
}

export function EditorToolbar({ editor }: EditorToolbarProps) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  if (!editor) return null;

  const openLinkInput = () => {
    const previousUrl = (editor.getAttributes('link').href as string) ?? '';
    setLinkUrl(previousUrl);
    setLinkOpen((prev) => !prev);
  };

  const applyLink = (e: FormEvent) => {
    e.preventDefault();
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
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    setLinkUrl('');
    setLinkOpen(false);
  };

  const btnClass = (active: boolean) =>
    `flex h-7 w-7 items-center justify-center rounded-lg transition-all duration-150 ${
      active
        ? 'bg-blue-50 text-blue-600'
        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
    }`;

  return (
    <div className="mb-1.5 animate-soft-pop">
      <div className="flex items-center gap-0.5 px-1 py-0.5">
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

        <span className="mx-1 h-4 w-px bg-slate-200" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          aria-label="Lista con viñetas"
          title="Lista con viñetas"
          className={btnClass(editor.isActive('bulletList'))}
        >
          <List className="h-3.5 w-3.5" strokeWidth={2.1} />
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().toggleTaskList().run()}
          aria-label="Lista de tareas"
          title="Lista de tareas"
          className={btnClass(editor.isActive('taskList'))}
        >
          <ListTodo className="h-3.5 w-3.5" strokeWidth={2.1} />
        </button>

        <span className="mx-1 h-4 w-px bg-slate-200" />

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
          aria-label="Enlace"
          title="Enlace"
          className={btnClass(editor.isActive('link') || linkOpen)}
        >
          <Link2 className="h-3.5 w-3.5" strokeWidth={2.1} />
        </button>
      </div>

      {linkOpen && (
        <form
          onSubmit={applyLink}
          className="mt-1.5 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 shadow-xs animate-soft-pop"
        >
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="Pega o escribe un enlace..."
            autoFocus
            className="min-w-0 flex-1 bg-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none"
          />
          {editor.isActive('link') && (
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
