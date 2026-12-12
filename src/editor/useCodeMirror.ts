import { useCallback, useEffect, useRef } from "react";
import { EditorView } from "@codemirror/view";
import type { ViewUpdate } from "@codemirror/view";
import {
  createEditorState,
  editorCompartments,
  lineNumbersExtension,
  wordWrapExtension,
} from "@/editor/setup";
import { editorRegistry } from "@/editor/registry";
import { useDocumentStore } from "@/state/document";
import { useCursorStore } from "@/state/cursor";
import { useSettingsStore } from "@/state/settings";

export function useCodeMirror(host: React.RefObject<HTMLDivElement>) {
  const viewRef = useRef<EditorView | null>(null);
  const lineNumbers = useSettingsStore((state) => state.lineNumbers);
  const wordWrap = useSettingsStore((state) => state.wordWrap);

  const handleUpdate = useCallback((update: ViewUpdate) => {
    const { state } = update;
    if (update.docChanged) {
      useDocumentStore.getState().setContent(state.doc.toString());
    }
    if (update.docChanged || update.selectionSet) {
      const range = state.selection.main;
      const line = state.doc.lineAt(range.head);
      useCursorStore
        .getState()
        .setCursor(
          line.number,
          range.head - line.from + 1,
          range.to - range.from,
        );
    }
  }, []);

  // Create the editor exactly once.
  useEffect(() => {
    const parent = host.current;
    if (!parent) return;

    const state = createEditorState({
      doc: useDocumentStore.getState().content,
      lineNumbersEnabled: useSettingsStore.getState().lineNumbers,
      wordWrapEnabled: useSettingsStore.getState().wordWrap,
      onUpdate: handleUpdate,
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;
    editorRegistry.set(view);

    // External document loads (opening files, reloads) replace the text.
    const unsubscribe = useDocumentStore.subscribe((next) => {
      const current = view.state.doc.toString();
      if (next.content !== current) {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: next.content },
          selection: { anchor: 0 },
          scrollIntoView: true,
        });
      }
    });

    return () => {
      unsubscribe();
      editorRegistry.set(null);
      viewRef.current = null;
      view.destroy();
    };
  }, [handleUpdate, host]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: editorCompartments.lineNumbers.reconfigure(
        lineNumbersExtension(lineNumbers),
      ),
    });
  }, [lineNumbers]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: editorCompartments.wordWrap.reconfigure(
        wordWrapExtension(wordWrap),
      ),
    });
  }, [wordWrap]);

  return viewRef;
}
