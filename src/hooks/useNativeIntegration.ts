import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  quitApp,
  readDocument,
  statDocument,
  takePendingOpenFiles,
} from "@/fs/api";
import { openDocumentFromPath } from "@/fs/documents";
import { ensureSessionRestored, flushSession } from "@/fs/session";
import { toast } from "@/state/toast";
import { useDocumentStore } from "@/state/document";
import { isMarkdownPath } from "@/lib/utils";
import { isTauri } from "@/lib/tauri";

const OPEN_FILES_EVENT = "evergreen:open-files";

/** Serialises open requests so rapid double-clicks never race. */
let openQueue: Promise<unknown> = Promise.resolve();

function queueOpen(paths: string[]) {
  if (paths.length === 0) return;

  const markdownPaths = paths.filter(isMarkdownPath);
  if (markdownPaths.length < paths.length) {
    toast("Evergreen only opens Markdown documents.", "default");
  }

  // Only one document can be on screen; when several arrive together we open
  // the last requested one.
  const target = markdownPaths[markdownPaths.length - 1];
  if (!target) return;

  openQueue = openQueue
    .then(async () => {
      await ensureSessionRestored();
      return openDocumentFromPath(target);
    })
    .catch(() => {});
}

/**
 * macOS file associations, drag & drop, unsaved-changes protection when
 * opening documents, silent session flush on close and external file change
 * detection.
 */
export function useNativeIntegration() {
  const [dragging, setDragging] = useState(false);

  // Files opened via Finder, `open -a`, or the Dock icon.
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;

    void (async () => {
      try {
        unlisten = await listen<string[]>(OPEN_FILES_EVENT, (event) => {
          if (disposed) return;
          if (Array.isArray(event.payload)) queueOpen(event.payload);
        });

        // Restore the previous session first so a launch-time file open still
        // runs through the unsaved-changes prompt instead of silently
        // discarding restored edits.
        await ensureSessionRestored();
        if (disposed) return;

        const pending = await takePendingOpenFiles();
        if (!disposed && pending.length > 0) queueOpen(pending);
      } catch {
        /* running in a plain browser during development */
      }
    })();

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  // Drag and drop from Finder.
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;

    void (async () => {
      try {
        unlisten = await getCurrentWebview().onDragDropEvent((event) => {
          if (disposed) return;
          const payload = event.payload;
          if (payload.type === "enter" || payload.type === "over") {
            setDragging(true);
          } else if (payload.type === "leave") {
            setDragging(false);
          } else if (payload.type === "drop") {
            setDragging(false);
            queueOpen(payload.paths);
          }
        });
      } catch {
        /* not running inside Tauri */
      }
    })();

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  // Close silently: save the session snapshot (including unsaved edits) and
  // quit, mirroring Windows Notepad. Shared by the red button and ⌘Q.
  useEffect(() => {
    if (!isTauri()) return;
    let unlistenClose: (() => void) | undefined;
    let unlistenQuit: (() => void) | undefined;
    let quitting = false;

    const requestQuit = async () => {
      if (quitting) return;
      quitting = true;
      try {
        // Persist unsaved document contents, baseline, path and caret to the
        // session only — the Markdown file itself is never written here.
        await flushSession();
      } catch {
        /* session persistence must never block closing */
      }

      try {
        await quitApp();
      } catch {
        /* Tauri unavailable; allow another close attempt */
        quitting = false;
      }
    };

    void (async () => {
      try {
        unlistenClose = await getCurrentWindow().onCloseRequested((event) => {
          // Drive closing ourselves so the session snapshot is flushed first.
          event.preventDefault();
          void requestQuit();
        });

        unlistenQuit = await listen("evergreen:quit-requested", () => {
          void requestQuit();
        });
      } catch {
        /* not running inside Tauri */
      }
    })();

    return () => {
      unlistenClose?.();
      unlistenQuit?.();
    };
  }, []);

  // Reload or warn when the file changes underneath us.
  useEffect(() => {
    if (!isTauri()) return;
    let lastCheck = 0;

    const checkForExternalChanges = async () => {
      const state = useDocumentStore.getState();
      if (!state.path || state.modifiedMs === null) return;
      if (Date.now() - lastCheck < 2500) return;
      lastCheck = Date.now();

      const activePath = state.path;
      try {
        const diskModified = await statDocument(activePath);
        if (diskModified === null) return;

        const latest = useDocumentStore.getState();
        if (latest.path !== activePath) return;
        if (diskModified === latest.modifiedMs) return;

        if (latest.content !== latest.baseline) {
          toast(
            "This document changed on disk. Saving will ask before overwriting.",
            "default",
          );
          return;
        }

        const payload = await readDocument(activePath);
        useDocumentStore.getState().load(payload);
        toast("Reloaded changes from disk", "default");
      } catch {
        /* the file may have been deleted or moved */
      }
    };

    window.addEventListener("focus", checkForExternalChanges);
    return () => window.removeEventListener("focus", checkForExternalChanges);
  }, []);

  return dragging;
}
