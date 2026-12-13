import { readDocument, readSessionFile, writeSessionFile } from "./api";
import { useCursorStore } from "@/state/cursor";
import { useDocumentStore } from "@/state/document";
import { useRecentStore } from "@/state/recent";
import { useSessionStore } from "@/state/session";
import { isTauri } from "@/lib/tauri";

export const SESSION_VERSION = 1;

export interface SessionDocument {
  path: string | null;
  name: string;
  /** Editor contents (only stored when there are unsaved edits). */
  content: string;
  /** Last saved-on-disk contents, used to keep restored edits dirty. */
  baseline: string;
  modifiedMs: number | null;
  dirty: boolean;
}

export interface SessionSnapshot {
  version: number;
  document: SessionDocument | null;
  cursor: { line: number; column: number } | null;
  savedAt: number;
}

const SAVE_DEBOUNCE_MS = 500;

/** Serialises writes so a fast follow-up save can never interleave. */
let writeChain: Promise<void> = Promise.resolve();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let restorePromise: Promise<void> | null = null;
/**
 * True until the launch-time restore has finished. Auto-save checks this so
 * rehydrated edits are never written back to the document on startup.
 */
let restorePending = false;

export const isSessionRestorePending = () => restorePending;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function parseSnapshot(raw: string): SessionSnapshot | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }

  const record = asRecord(data);
  if (!record || record.version !== SESSION_VERSION) return null;

  const docRecord = asRecord(record.document);
  let document: SessionDocument | null = null;

  if (docRecord) {
    const path = typeof docRecord.path === "string" ? docRecord.path : null;
    const name =
      typeof docRecord.name === "string" ? docRecord.name : "Untitled.md";
    const content =
      typeof docRecord.content === "string" ? docRecord.content : "";
    const baseline =
      typeof docRecord.baseline === "string" ? docRecord.baseline : "";
    const modifiedMs =
      typeof docRecord.modifiedMs === "number" ? docRecord.modifiedMs : null;
    const dirty =
      typeof docRecord.dirty === "boolean"
        ? docRecord.dirty
        : content !== baseline;

    if (path || content.length > 0 || dirty) {
      document = { path, name, content, baseline, modifiedMs, dirty };
    }
  }

  const cursorRecord = asRecord(record.cursor);
  const cursor =
    cursorRecord &&
    typeof cursorRecord.line === "number" &&
    typeof cursorRecord.column === "number"
      ? { line: cursorRecord.line, column: cursorRecord.column }
      : null;

  return {
    version: SESSION_VERSION,
    document,
    cursor,
    savedAt: typeof record.savedAt === "number" ? record.savedAt : Date.now(),
  };
}

function documentSnapshot(): SessionDocument | null {
  const state = useDocumentStore.getState();
  const dirty = state.content !== state.baseline;

  // An untouched, untitled document is not worth restoring.
  if (!state.path && !dirty && state.content.length === 0) return null;

  return {
    path: state.path,
    name: state.name,
    // Clean documents are re-read from disk on restore, so skip their bodies.
    content: dirty ? state.content : "",
    baseline: dirty ? state.baseline : "",
    modifiedMs: state.modifiedMs,
    dirty,
  };
}

function buildSnapshot(): SessionSnapshot {
  const cursor = useCursorStore.getState();
  return {
    version: SESSION_VERSION,
    document: documentSnapshot(),
    cursor: { line: cursor.line, column: cursor.column },
    savedAt: Date.now(),
  };
}

function cancelScheduledSave() {
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
}

function enqueue(operation: () => Promise<void>): Promise<void> {
  writeChain = writeChain.then(operation, operation);
  return writeChain;
}

async function persistSnapshot(snapshot: SessionSnapshot): Promise<void> {
  try {
    await writeSessionFile(JSON.stringify(snapshot));
  } catch {
    /* Session persistence must never interrupt editing. */
  }
}

/** Writes the latest document and caret to disk immediately. */
export function persistSessionNow(): Promise<void> {
  // Never overwrite the on-disk session with the empty boot state before the
  // launch-time restore has finished reading it.
  if (!isTauri() || restorePending) return Promise.resolve();
  const snapshot = buildSnapshot();
  return enqueue(() => persistSnapshot(snapshot));
}

/** Coalesces rapid edits so we persist at most a couple of times a second. */
export function scheduleSessionSave(): void {
  if (!isTauri() || saveTimer !== null) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void persistSessionNow();
  }, SAVE_DEBOUNCE_MS);
}

/** Flushes any pending save; used before quitting or closing the window. */
export async function flushSession(): Promise<void> {
  cancelScheduledSave();
  await persistSessionNow();
}

function restoreCursor(cursor: { line: number; column: number } | null) {
  if (!cursor) return;
  useCursorStore.getState().setCursor(cursor.line, cursor.column, 0);
  useSessionStore.getState().setPendingCursor({
    line: cursor.line,
    column: cursor.column,
  });
}

function isDocumentPristine(): boolean {
  const state = useDocumentStore.getState();
  return (
    state.path === null &&
    state.content.length === 0 &&
    state.baseline.length === 0 &&
    state.saveState === "clean"
  );
}

async function restoreUnsavedDocument(
  document: SessionDocument,
  cursor: { line: number; column: number } | null,
) {
  let path = document.path;
  let name = document.name;
  let modifiedMs = document.modifiedMs;

  if (path) {
    try {
      // Confirm the original still exists, but keep the session contents and
      // its modified timestamp so saving detects external changes.
      const onDisk = await readDocument(path);
      name = onDisk.name;
    } catch {
      // The original file is gone. Keep the text, but require Save As so we
      // never recreate or overwrite an unexpected path.
      path = null;
      modifiedMs = null;
    }
  }

  // If the user started typing while the file was being checked, keep their
  // input rather than replacing it with an older session.
  if (!isDocumentPristine()) return;

  useDocumentStore.getState().restore({
    path,
    name,
    content: document.content,
    baseline: document.baseline,
    modifiedMs,
  });

  if (path) {
    useRecentStore.getState().add({ path, name });
  }
  restoreCursor(cursor);
}

async function restoreSavedDocument(
  document: SessionDocument,
  cursor: { line: number; column: number } | null,
) {
  if (!document.path) {
    restoreCursor(cursor);
    return;
  }

  try {
    const payload = await readDocument(document.path);
    if (!isDocumentPristine()) return;
    useDocumentStore.getState().load(payload);
    useRecentStore.getState().add({
      path: payload.path,
      name: payload.name,
    });
    restoreCursor(cursor);
  } catch {
    // The file was moved or deleted; there is nothing safe to reopen.
  }
}

async function doRestore(): Promise<void> {
  try {
    if (!isTauri()) return;

    let raw: string | null = null;
    try {
      raw = await readSessionFile();
    } catch {
      return;
    }
    if (!raw) return;

    const snapshot = parseSnapshot(raw);
    if (!snapshot) return;

    // A document opened from Finder or the command line may already be
    // loaded. Never clobber it with an older session.
    if (!isDocumentPristine()) return;

    const document = snapshot.document;
    if (!document) {
      restoreCursor(snapshot.cursor);
      return;
    }

    if (document.dirty) {
      await restoreUnsavedDocument(document, snapshot.cursor);
    } else if (document.path) {
      await restoreSavedDocument(document, snapshot.cursor);
    } else {
      restoreCursor(snapshot.cursor);
    }
  } finally {
    restorePending = false;
  }
}

/**
 * Restores the last session exactly once per launch. Callers that open
 * launch-time files should await this first so unsaved edits are protected by
 * the usual save / discard / cancel prompt.
 */
export function ensureSessionRestored(): Promise<void> {
  if (!restorePromise) {
    // Set synchronously so no edit or flush can slip through before the
    // first await inside doRestore.
    restorePending = isTauri();
    restorePromise = doRestore();
  }
  return restorePromise;
}

/** Starts persisting document and caret changes. Returns an unsubscribe fn. */
export function startSessionTracking(): () => void {
  const unsubscribeDocument = useDocumentStore.subscribe((state, previous) => {
    if (
      state.content !== previous.content ||
      state.path !== previous.path ||
      state.name !== previous.name ||
      state.baseline !== previous.baseline ||
      state.modifiedMs !== previous.modifiedMs
    ) {
      scheduleSessionSave();
    }
  });

  const unsubscribeCursor = useCursorStore.subscribe((state, previous) => {
    if (state.line !== previous.line || state.column !== previous.column) {
      scheduleSessionSave();
    }
  });

  return () => {
    unsubscribeDocument();
    unsubscribeCursor();
  };
}
