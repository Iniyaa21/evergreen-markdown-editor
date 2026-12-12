import { useEffect } from "react";
import { redo, undo } from "@codemirror/commands";
import { openSearchPanel } from "@codemirror/search";
import { editorRegistry } from "@/editor/registry";
import {
  newDocument,
  openDocumentViaDialog,
  saveCurrentDocument,
  saveDocumentAs,
} from "@/fs/documents";
import { DEFAULT_SETTINGS, useSettingsStore } from "@/state/settings";
import { useUiStore } from "@/state/ui";

const isInsideEditor = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;
  if (!element) return false;
  return Boolean(element.closest(".cm-editor"));
};

const isFormField = (target: EventTarget | null) => {
  const element = target as HTMLElement | null;
  if (!element) return false;
  const tag = element.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
};

export function useKeyboardShortcuts() {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const meta = event.metaKey || event.ctrlKey;
      if (!meta || event.altKey) return;

      const key = event.key.toLowerCase();
      const settings = useSettingsStore.getState();
      const inEditor = isInsideEditor(event.target);

      switch (key) {
        case "o":
          event.preventDefault();
          void openDocumentViaDialog();
          break;

        case "s":
          event.preventDefault();
          if (event.shiftKey) void saveDocumentAs();
          else void saveCurrentDocument();
          break;

        case "n":
          event.preventDefault();
          void newDocument();
          break;

        case "f": {
          // Leave ⌘F to native text fields inside Settings.
          if (isFormField(event.target)) return;
          event.preventDefault();
          const view = editorRegistry.get();
          if (view) {
            view.focus();
            openSearchPanel(view);
          }
          break;
        }

        case "=":
        case "+":
          event.preventDefault();
          settings.adjustEditorFontSize(1);
          break;

        case "-":
        case "_":
          event.preventDefault();
          settings.adjustEditorFontSize(-1);
          break;

        case "0":
          event.preventDefault();
          settings.update("editorFontSize", DEFAULT_SETTINGS.editorFontSize);
          break;

        case ",":
          event.preventDefault();
          useUiStore.getState().setSettingsOpen(true);
          break;

        case "l":
          if (event.shiftKey) {
            event.preventDefault();
            const order = ["light", "dark", "system"] as const;
            const index = order.indexOf(settings.appearance);
            settings.update(
              "appearance",
              order[(index + 1) % order.length] ?? "system",
            );
          }
          break;

        case "z":
          if (inEditor) return; // CodeMirror owns undo inside the editor
          event.preventDefault();
          {
            const view = editorRegistry.get();
            if (view) (event.shiftKey ? redo : undo)(view);
          }
          break;

        case "y":
          if (inEditor) return;
          event.preventDefault();
          {
            const view = editorRegistry.get();
            if (view) redo(view);
          }
          break;

        default:
          break;
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
}
