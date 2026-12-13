import { readDocument, saveDocument } from "./api";
import { pickMarkdownFile, pickSaveLocation } from "./dialogs";
import { ensureSessionRestored, flushSession } from "./session";
import { useDocumentStore } from "@/state/document";
import { useRecentStore } from "@/state/recent";
import { requestConfirmation, requestUnsavedChoice } from "@/state/prompt";
import { toast } from "@/state/toast";
import { messageFromError } from "@/lib/utils";

/** Tracks in-flight saves so Cmd+S spam can't interleave writes. */
let saveInFlight: Promise<boolean> | null = null;

const isDirty = () => {
  const state = useDocumentStore.getState();
  return state.content !== state.baseline;
};

/**
 * Resolves `true` when it is safe to replace the current document.
 * Prompts (save / discard / cancel) when there are unsaved edits.
 */
export async function confirmDiscardIfDirty(): Promise<boolean> {
  if (!isDirty()) return true;

  const name = useDocumentStore.getState().name;
  const choice = await requestUnsavedChoice(name);

  if (choice === "cancel") return false;
  if (choice === "discard") return true;

  // "save" — the save flow itself may present a Save As panel.
  return saveCurrentDocument();
}

/** Opens a document by absolute path, guarding unsaved work first. */
export async function openDocumentFromPath(path: string): Promise<boolean> {
  // Finish restoring the previous session first so its unsaved edits are
  // protected by the prompt below.
  await ensureSessionRestored();
  if (!(await confirmDiscardIfDirty())) return false;

  try {
    const payload = await readDocument(path);
    useDocumentStore.getState().load(payload);
    useRecentStore.getState().add({ path: payload.path, name: payload.name });
    void flushSession();
    return true;
  } catch (error) {
    toast(messageFromError(error), "error");
    return false;
  }
}

/** Native open panel. */
export async function openDocumentViaDialog(): Promise<boolean> {
  let path: string | null = null;
  try {
    path = await pickMarkdownFile();
  } catch (error) {
    toast(messageFromError(error), "error");
    return false;
  }

  if (!path) return false;
  return openDocumentFromPath(path);
}

/** Save to the current file, or fall back to Save As for untitled documents. */
export async function saveCurrentDocument(
  options: { silent?: boolean } = {},
): Promise<boolean> {
  const state = useDocumentStore.getState();

  if (!state.path) return saveDocumentAs();

  if (saveInFlight) return saveInFlight;

  saveInFlight = (async () => {
    const store = useDocumentStore.getState();
    const snapshot = store.content;
    const targetPath = store.path as string;
    store.markSaving();

    try {
      let result = await saveDocument({
        path: targetPath,
        content: snapshot,
        expectedModifiedMs: store.modifiedMs,
      });

      if (result.conflict) {
        const overwrite = await requestConfirmation({
          title: "This file changed on disk",
          body: `${result.name} was modified by another app since you opened it. Overwriting replaces those changes with what you have here.`,
          confirmLabel: "Overwrite",
          cancelLabel: "Keep my changes unsaved",
          tone: "danger",
        });

        if (!overwrite) {
          useDocumentStore.setState({
            saveState: isDirty() ? "dirty" : "clean",
          });
          return false;
        }

        result = await saveDocument({
          path: targetPath,
          content: snapshot,
          expectedModifiedMs: null,
          force: true,
        });
      }

      // The user may have switched documents while the write was in flight;
      // never attribute this save to a different document.
      if (useDocumentStore.getState().path !== targetPath) return true;

      useDocumentStore.getState().markSaved(result, snapshot);
      void flushSession();

      if (!options.silent) {
        toast(`Saved ${result.name}`, "success");
      }
      return true;
    } catch (error) {
      const message = messageFromError(error);
      useDocumentStore.getState().markError(message);
      toast(message, "error");
      return false;
    } finally {
      saveInFlight = null;
    }
  })();

  return saveInFlight;
}

/** Always shows the native save panel. */
export async function saveDocumentAs(): Promise<boolean> {
  const state = useDocumentStore.getState();

  let target: string | null = null;
  try {
    target = await pickSaveLocation(
      state.path,
      state.path ? state.name : "Untitled.md",
    );
  } catch (error) {
    toast(messageFromError(error), "error");
    return false;
  }

  if (!target) return false;

  // Saving over the document we already have open should still respect
  // external-change detection.
  if (state.path === target) return saveCurrentDocument();

  const snapshot = useDocumentStore.getState().content;
  const previousPath = state.path;
  useDocumentStore.getState().markSaving();

  try {
    const result = await saveDocument({
      path: target,
      content: snapshot,
      expectedModifiedMs: null,
      force: true,
    });

    useRecentStore.getState().add({ path: result.path, name: result.name });

    if (useDocumentStore.getState().path !== previousPath) return true;

    useDocumentStore.getState().markSaved(result, snapshot);
    void flushSession();
    toast(`Saved ${result.name}`, "success");
    return true;
  } catch (error) {
    const message = messageFromError(error);
    useDocumentStore.getState().markError(message);
    toast(message, "error");
    return false;
  }
}

/** Starts an empty untitled document, guarding unsaved work first. */
export async function newDocument(): Promise<boolean> {
  await ensureSessionRestored();
  if (!(await confirmDiscardIfDirty())) return false;
  useDocumentStore.getState().startNewDocument();
  void flushSession();
  return true;
}

/** Reopens a recent file. */
export async function openRecentFile(path: string): Promise<boolean> {
  const opened = await openDocumentFromPath(path);
  if (!opened) {
    useRecentStore.getState().remove(path);
  }
  return opened;
}
