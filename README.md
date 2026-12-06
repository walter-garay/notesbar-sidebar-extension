# Notesbar — Minimalist Sidebar Notes Extension for Chrome & Brave

**Notesbar** is a lightweight, fast, and minimalist **Manifest V3 browser extension** for **Google Chrome** and **Brave** that adds a clean side-panel workspace for quick notes, checklists, links, and tags — automatically synced to **Supabase**.

Open or close your notes anytime with a single click on the toolbar icon or via keyboard shortcut (`Ctrl+Shift+Y` / `Cmd+Shift+Y`).

---

## Screenshots

### Light mode
![Notesbar Light Mode](docs/screenshots/notesbar-light-1280x800.png)

### Soft dark mode
![Notesbar Dark Mode](docs/screenshots/notesbar-dark-1280x800.png)

---

## Features

- **Native Browser Side Panel (Manifest V3):** Works seamlessly in Google Chrome and Brave without cluttering your tabs.
- **Minimalist Rich-Text Note Cards:** Click any note card to edit with a clean 6-tool toolbar:
  - Bold & Italic
  - Bullet lists & Interactive checklists
  - Blockquotes & Inline links
- **Smart Optimized Autosave:** Debounced cloud sync (`1,000 ms`), dirty-check diffing, instant flush on blur/panel close, and local optimistic cache (`chrome.storage.local`) for zero-lag startup.
- **Flexible Ordering & Archiving:**
  - Recently edited notes automatically rise to the top.
  - Reorder manually with Up/Down arrows or smooth Drag & Drop (`@dnd-kit`), updating a single row with fractional `sort_order`.
  - Archive completed notes to the bottom with one click and restore them anytime.
- **Tags & Multiselect Filtering:** Organize notes with inline tags and filter across one or multiple tags simultaneously.
- **Relevance Search Across History:** Fast PostgreSQL full-text + trigram (`pg_trgm`) search ranked by best match, with infinite scroll pagination (30 cards per batch).
- **Private Cloud Sync:** Email & password authentication via Supabase Auth with strict Row Level Security (RLS).

---

## Tech Stack

- **Extension:** Chrome/Brave Manifest V3 (`sidePanel`, `storage`, `commands`)
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4
- **Rich Text Editor:** Tiptap
- **Drag & Drop:** `@dnd-kit/core`, `@dnd-kit/sortable`
- **Backend & Database:** Supabase (PostgreSQL, Auth, RLS, `pg_trgm` RPC)

---

## Local Installation (Chrome & Brave)

### 1. Clone and build

```bash
git clone https://github.com/walter-garay/notesbar-sidebar-extension.git
cd notesbar-sidebar-extension
npm install
```

Create a `.env` file from `.env.example` and add your Supabase project URL and publishable key:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Build the extension bundle:

```bash
npm run build
```

This generates the ready-to-load extension inside the `dist/` folder.

### 2. Load into Brave or Google Chrome

1. Open `brave://extensions` (or `chrome://extensions`).
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click **Load unpacked** (*Cargar descomprimida*).
4. Select the **`dist/`** folder inside this project.
5. Pin **Notesbar** from the puzzle icon in your browser toolbar and press **`Ctrl+Shift+Y`** (or click the icon) to open the sidebar.

---

## License

MIT
