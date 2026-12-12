import { open, save } from "@tauri-apps/plugin-dialog";

const MARKDOWN_FILTER = {
  name: "Markdown",
  extensions: ["md", "markdown", "mdown", "mkd"],
};

/** Native macOS open panel limited to Markdown documents. */
export async function pickMarkdownFile(): Promise<string | null> {
  const selected = await open({
    title: "Open Markdown Document",
    multiple: false,
    directory: false,
    filters: [MARKDOWN_FILTER],
  });

  return typeof selected === "string" ? selected : null;
}

/** Native macOS save panel. */
export async function pickSaveLocation(
  defaultPath: string | null,
  defaultName = "Untitled.md",
): Promise<string | null> {
  const selected = await save({
    title: "Save Markdown Document",
    defaultPath: defaultPath ?? defaultName,
    filters: [MARKDOWN_FILTER],
  });

  if (!selected) return null;

  // If the user typed no extension, keep it a Markdown document.
  return /\.(md|markdown|mdown|mkd|mdtext)$/i.test(selected)
    ? selected
    : `${selected}.md`;
}
