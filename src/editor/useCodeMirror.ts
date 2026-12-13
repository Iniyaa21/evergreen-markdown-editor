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
import { useSessionStore } from "@/state/session";
import { useSettingsStore } from "@/state/settings";

/** Moves the caret to a 1-based line/column, clamped to the document. */
function applyCursor(view: EditorView, line: number, column: number) {
  const doc = view.state.doc;
  const targetLine = doc.line(Math.max(1, Math.min(doc.lines, line)));
  const position = Math.min(
    targetLine.to,
    targetLine.from + Math.max(0, column - 1),
  );
  view.dispatch({
    selection: { anchor: position },
    scrollIntoView: true,
  });
}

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

    // CodeMirror measures its viewport as soon as it is created. If that
    // happens before the pane has been laid out — or while the window is
    // occluded/backgrounded and animation frames are throttled — it records a
    // zero editor height and then assumes the whole document fits on screen.
    // From that point the caret stops pulling the view, so arrow keys walk the
    // cursor below the fold without ever scrolling the editor. Re-measure once
    // the browser has laid the editor out, and again whenever the host resizes
    // or the window regains focus.
    const remeasure = () => view.requestMeasure();
    const frame = window.requestAnimationFrame(remeasure);
    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(remeasure);
    resizeObserver?.observe(parent);
    window.addEventListener("focus", remeasure);
    document.addEventListener("visibilitychange", remeasure);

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

    // Restore the caret saved with the session once its text has been applied.
    const applyPendingCursor = () => {
      const pending = useSessionStore.getState().pendingCursor;
      if (!pending) return;
      useSessionStore.getState().setPendingCursor(null);
      applyCursor(view, pending.line, pending.column);
    };
    applyPendingCursor();
    const unsubscribeSession = useSessionStore.subscribe(applyPendingCursor);

    return () => {
      unsubscribe();
      unsubscribeSession();
      window.cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      window.removeEventListener("focus", remeasure);
      document.removeEventListener("visibilitychange", remeasure);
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
