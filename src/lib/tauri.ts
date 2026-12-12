/**
 * True when running inside the Tauri webview. The API modules throw
 * synchronously outside of it, which would take down the React tree during
 * development in a plain browser.
 */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}
