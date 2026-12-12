# Welcome to Evergreen

A small, calm place to write **Markdown** on your Mac. Everything here is a real
document on your disk — open it, edit it, and save it back.

> Evergreen is designed to feel like a beautifully typeset notebook rather than a
> developer tool. The preview on the right updates as you type.

## Getting started

1. Open a document with ⌘O, or drag one into the window.
2. Write in the editor on the left.
3. Save with ⌘S. If the document is untitled, Evergreen asks where to put it.

### A few things worth knowing

- Press ⌘⇧L to cycle between light, dark and system themes.
- Drag the divider to rebalance the editor and preview, or double-click it to reset.
- Auto-save can be enabled in Settings (⌘,).
- Every setting and your recent documents persist between launches.

## Typography

Evergreen ships with local fonts so it works offline: **Inter** for the interface,
**IBM Plex Mono** or **JetBrains Mono** for editing, and **Lora** or
**Source Serif 4** for the preview. _Italics_, ~~strikethrough~~ and `inline code`
are all supported.

## Task list

- [x] Open a real file from disk
- [x] Live preview with GitHub Flavoured Markdown
- [ ] Write something of your own
- [ ] Close the app and delight in the unsaved-changes prompt

## Code

```ts
type Theme = "light" | "dark" | "system";

export function resolveTheme(
  appearance: Theme,
  prefersDark: boolean,
): "light" | "dark" {
  if (appearance === "system") return prefersDark ? "dark" : "light";
  return appearance;
}
```

```rust
fn main() {
    evergreen_lib::run();
}
```

## Tables

| Feature      | Status | Notes                                  |
| ------------ | :----: | -------------------------------------- |
| Live preview |   ✅   | Debounced so long documents stay fluid |
| Auto-save    |   ✅   | Configurable delay in Settings         |
| File assoc.  |   ✅   | `.md` and `.markdown`                  |

## A local image

![Evergreen sprig](./sprig.png)

---

### Last but not least

Links open in your browser: [Tauri](https://tauri.app) and
[CommonMark](https://commonmark.org). Headings get anchor ids, so
[jump back to the top](#welcome-to-evergreen) works too.

Happy writing.
