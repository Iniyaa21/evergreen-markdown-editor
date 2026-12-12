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
import { openDocumentFromPath, saveCurrentDocument } from "@/fs/documents";
import { toast } from "@/state/toast";
import { useDocumentStore } from "@/state/document";
import { requestUnsavedChoice } from "@/state/prompt";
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
    .then(() => openDocumentFromPath(target))
    .catch(() => {});
}

/**
 * macOS file associations, drag & drop, unsaved-changes protection on close and
 * external file change detection.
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

  // Ask about unsaved work, then quit — shared by the red button and ⌘Q.
  useEffect(() => {
    if (!isTauri()) return;
    let unlistenClose: (() => void) | undefined;
    let unlistenQuit: (() => void) | undefined;
    let quitting = false;

    const requestQuit = async () => {
      if (quitting) return;
      quitting = true;
      try {
        const state = useDocumentStore.getState();
        if (state.content !== state.baseline) {
          const choice = await requestUnsavedChoice(state.name);
          if (choice === "cancel") return;
          if (choice === "save") {
            const saved = await saveCurrentDocument();
            if (!saved) return;
          }
        }
        await quitApp();
      } catch {
        /* the user cancelled or Tauri is unavailable */
      } finally {
        quitting = false;
      }
    };

    void (async () => {
      try {
        unlistenClose = await getCurrentWindow().onCloseRequested((event) => {
          // We always drive closing ourselves so unsaved work is never lost.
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
