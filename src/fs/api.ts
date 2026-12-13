import { invoke } from "@tauri-apps/api/core";

export interface DocumentPayload {
  path: string;
  name: string;
  content: string;
  modifiedMs: number;
  size: number;
}

export interface SaveResult {
  path: string;
  name: string;
  modifiedMs: number;
  size: number;
  conflict: boolean;
}

/** Reads a Markdown document from disk. */
export const readDocument = (path: string) =>
  invoke<DocumentPayload>("read_document", { path });

/**
 * Writes a Markdown document to disk atomically.
 * When `expectedModifiedMs` no longer matches the file on disk the command
 * reports `conflict: true` and nothing is written.
 */
export const saveDocument = (options: {
  path: string;
  content: string;
  expectedModifiedMs?: number | null;
  force?: boolean;
}) =>
  invoke<SaveResult>("save_document", {
    path: options.path,
    content: options.content,
    expectedModifiedMs: options.expectedModifiedMs ?? null,
    force: options.force ?? false,
  });

/** Last-modified timestamp of a document, or `null` when it is gone. */
export const statDocument = (path: string) =>
  invoke<number | null>("stat_document", { path });

/** Local image (relative to a document) as a data URL, for the preview. */
export const readImageDataUrl = (path: string) =>
  invoke<string>("read_image_data_url", { path });

/** Files macOS asked us to open before the frontend finished booting. */
export const takePendingOpenFiles = () =>
  invoke<string[]>("take_pending_open_files");

/** Persisted session snapshot, or `null` when nothing was saved. */
export const readSessionFile = () => invoke<string | null>("read_session");

/** Persists the session snapshot to the app data directory. */
export const writeSessionFile = (content: string) =>
  invoke<void>("write_session", { content });

/** Removes the persisted session (e.g. after the user discards edits). */
export const removeSessionFile = () => invoke<void>("clear_session");

/** Quits the application once unsaved work has been handled. */
export const quitApp = () => invoke<void>("quit_app");
