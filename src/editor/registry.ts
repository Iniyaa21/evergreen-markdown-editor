import { EditorView } from "@codemirror/view";

/**
 * A tiny registry so toolbar buttons and shortcuts can act on the single
 * CodeMirror instance without prop-drilling or React state churn.
 */
let currentView: EditorView | null = null;

export const editorRegistry = {
  set(view: EditorView | null) {
    currentView = view;
  },
  get(): EditorView | null {
    return currentView;
  },
  focus() {
    currentView?.focus();
  },
  scrollToTop() {
    if (!currentView) return;
    currentView.dispatch({ selection: { anchor: 0 }, scrollIntoView: true });
  },
  text(): string {
    if (!currentView) return "";
    const { state } = currentView;
    const range = state.selection.main;
    return range.empty ? "" : state.sliceDoc(range.from, range.to);
  },
};
