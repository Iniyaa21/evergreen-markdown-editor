# Evergreen

A fast, minimalist, quietly festive Markdown editor for macOS. Evergreen opens, edits,
previews and saves real Markdown files from your disk and is meant to replace VS Code
for everyday writing — not to feel like an IDE.

- Native desktop app built with **Tauri 2** (Rust) and **React + TypeScript**
- **CodeMirror 6** editor and a continuously updating, beautifully typeset preview
- Light, dark and follow-system themes with locally bundled fonts (works offline)
- Real filesystem integration: native open/save panels, auto-save, recent files,
  drag and drop, macOS file associations, unsaved-change protection
- Under 7 MB installed, no Electron

## Screenshots

<p align="center">
  <a href="assets/screenshots/editor-dark.png">
    <img src="assets/screenshots/editor-dark.png" alt="Evergreen in dark theme: Markdown editor on the left, typeset live preview on the right" width="900">
  </a>
</p>
<p align="center"><sub><i>Dark : editor and live preview, side by side</i></sub></p>

---
<p align="center">
  <a href="assets/screenshots/editor-light.png">
    <img src="assets/screenshots/editor-light.png" alt="Evergreen in light theme: Markdown editor on the left, typeset live preview on the right" width="900">
  </a>
</p>
<p align="center"><sub><i>Light : the same document, same layout</sub></i></p>

## Requirements

| Tool                     | Version                       |
| ------------------------ | ----------------------------- |
| macOS                    | 10.15 (Catalina) or newer     |
| Node.js                  | 18 or newer (20+ recommended) |
| Rust                     | 1.77 or newer (`rustup`)      |
| Xcode Command Line Tools | `xcode-select --install`      |

## Getting started

```bash
npm install          # install frontend dependencies
npm run dev:app      # run the desktop app with hot reload
```

`npm run dev` alone starts only the Vite dev server (useful for UI work in a browser —
native features are guarded and simply do nothing there).

## Building

```bash
npm run build:app    # -> src-tauri/target/release/bundle/macos/Evergreen.app
npm run build:dmg    # -> src-tauri/target/release/bundle/dmg/Evergreen_1.0.0_aarch64.dmg
```

Artifacts land in [`src-tauri/target/release/bundle`](src-tauri/target/release/bundle).
The DMG contains the app plus an Applications shortcut, so installing is a drag-and-drop.

### Making Evergreen the default Markdown app

1. Move `Evergreen.app` to `/Applications` (LaunchServices only registers apps from
   stable locations).
2. Launch it once so macOS registers the `.md` and `.markdown` document types.
3. In Finder, select a Markdown file → **Get Info** → **Open with** → **Evergreen** →
   **Change All…**.

Double-clicking a Markdown file will now launch Evergreen, and opening another file while
Evergreen is already running reuses the same window.

> The build is unsigned. On another Mac, right-click the app → **Open** the first time
> (or sign and notarise it with your Developer ID for distribution).

## Keyboard shortcuts

| Shortcut | Action                               |
| -------- | ------------------------------------ |
| ⌘O       | Open document                        |
| ⌘S       | Save                                 |
| ⇧⌘S      | Save As…                             |
| ⌘N       | New document                         |
| ⌘Z / ⇧⌘Z | Undo / Redo                          |
| ⌘F       | Find in editor                       |
| ⌘+ / ⌘−  | Increase / decrease editor font size |
| ⌘0       | Reset editor font size               |
| ⌘,       | Settings                             |
| ⇧⌘L      | Cycle Light → Dark → System          |

Editor keys follow writing expectations: **Enter** continues lists and quotes,
**Backspace** removes Markdown markup instead of raw characters, and Tab indents.

## Features

**Editor** — CodeMirror 6 with Markdown syntax highlighting driven by CSS custom
properties (theme switches never rebuild the editor), wrapping, optional line numbers,
bracket handling, list continuation, search, undo history and a calm caret.

**Preview** — GitHub Flavoured Markdown via `react-markdown` + `remark-gfm`, syntax
highlighting with `rehype-highlight`, task lists, tables, footnotes, heading anchors,
local images (read through Rust as data URLs) and internal links that open in Evergreen.
Rendering is debounced (140 ms) so long documents stay responsive.

**Files** — Native open/save panels limited to Markdown, atomic writes (temp file +
rename), 25 MB guard, UTF-8 validation, recent-document menu, drag and drop, Reveal in
Finder, and optional debounced auto-save with a configurable delay.

**Safety** — Unsaved edits are never discarded silently:

- Replacing the current document, closing the window or quitting (⌘Q) asks
  **Save / Don't Save / Cancel**.
- Saves compare the file's last-modified timestamp with the version you opened. If the
  file changed on disk, Evergreen asks before overwriting.
- If a document changes on disk while you have no unsaved edits, the preview quietly
  reloads it and tells you.

**Design** — Two complete themes, Inter for chrome, IBM Plex Mono / JetBrains Mono for
writing, Lora / Source Serif 4 for the preview, all bundled locally. Christmas is present
as a fir-tree mark, a holly sprig, a resting garland of lights along the toolbar and a
snowflake in empty states. Decorations and motion can each be switched off, so the app
looks intentional in July too.

**Persistence** — Theme, typography, editor options, auto-save, split position, pane
visibility and recent documents survive relaunch (stored in the app's WebKit local
storage; no data leaves your machine).

## Project structure

```
src/
  App.tsx                 App shell: toolbar, split view, status bar, overlays
  components/             Toolbar, StatusBar, SplitView, EditorPane, dialogs, decorations
  editor/                 CodeMirror setup, syntax palette, registry, React binding
  preview/                Debounced preview, local image resolution
  fs/                     Tauri invoke wrappers, native dialogs, document use-cases
  hooks/                  Shortcuts, auto-save, native integration, window title
  state/                  Zustand stores: document, settings, layout, recents, prompts, toasts
  theme/                  Theme resolution and CSS custom-property syncing
  styles/globals.css      Design tokens (light/dark), typography, CodeMirror, preview styles
src-tauri/
  src/files.rs            Rust commands: read, save (atomic + conflict detection), stat, images
  src/lib.rs              App setup, macOS open-file events, quit guard
  tauri.conf.json         Window, CSP, bundle, file associations (.md, .markdown)
  capabilities/           Minimal permission set (dialog, opener, window title/destroy)
samples/welcome.md        A document showing off the supported Markdown features
```

### Architecture notes

- **Filesystem logic lives in Rust**, exposed through four narrow commands. The webview
  never gets a filesystem scope — no `fs` plugin, no arbitrary path access.
- **State is split** so typing only re-renders the status bar and the debounced preview;
  CodeMirror owns its own document and is created exactly once.
- **Themes use CSS variables** for tokens _and_ syntax colours, so switching themes is a
  single attribute change.
- **Native events** (`RunEvent::Opened`, close/quit requests, drag and drop) are funnelled
  through [`useNativeIntegration`](src/hooks/useNativeIntegration.ts), which serialises
  open requests and routes everything through the unsaved-changes guard.

## Tests

```bash
npm run typecheck    # TypeScript, strict
npm test             # Rust unit + integration tests for the filesystem layer
```

The Rust suite covers reading and saving documents, conflict detection for external
modifications, forced overwrite, rejection of non-Markdown paths, missing files, and the
image data-URL command (7 tests).

### Manual checklist for a packaged build

1. Double-click a `.md` file → Evergreen launches with it.
2. With Evergreen running, open another file → same window, new document.
3. Edit → the toolbar dot and the status bar show unsaved changes; ⌘S writes the file
   (verify in Finder/`cat`).
4. ⇧⌘S → save to a new name; the toolbar and recent menu update.
5. Edit something, then ⌘O/⌘N/close/⌘Q → the save prompt appears; Cancel keeps your text.
6. Change the file in another editor while Evergreen holds unsaved edits → saving asks
   before overwriting.
7. Drag a `.md` file onto the window → it opens; other file types are refused politely.
8. Toggle Light/Dark/System, change fonts and sizes, restart → everything is remembered.
9. Enable auto-save, type, wait → the status bar returns to "Saved".
10. Hide a pane, resize the divider, restart → layout is remembered.

## License

MIT — do what you like with it.
