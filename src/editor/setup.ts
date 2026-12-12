import {
  EditorState,
  type Extension,
  Prec,
  Compartment,
} from "@codemirror/state";
import {
  EditorView,
  keymap,
  lineNumbers,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightSpecialChars,
  scrollPastEnd,
  placeholder,
  rectangularSelection,
  crosshairCursor,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands";
import {
  markdown,
  markdownLanguage,
  insertNewlineContinueMarkup,
  deleteMarkupBackward,
} from "@codemirror/lang-markdown";
import {
  bracketMatching,
  indentOnInput,
  syntaxHighlighting,
} from "@codemirror/language";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
} from "@codemirror/autocomplete";
import {
  search,
  searchKeymap,
  highlightSelectionMatches,
} from "@codemirror/search";

import { evergreenHighlight } from "./highlight";

export const PLACEHOLDER_TEXT = "Start writing something worth keeping…";

/** Compartments let us reconfigure a few options without rebuilding the view. */
export const editorCompartments = {
  lineNumbers: new Compartment(),
  wordWrap: new Compartment(),
};

export const lineNumbersExtension = (enabled: boolean): Extension =>
  enabled ? lineNumbers() : [];

export const wordWrapExtension = (enabled: boolean): Extension =>
  enabled ? EditorView.lineWrapping : [];

export function createEditorState(options: {
  doc: string;
  lineNumbersEnabled: boolean;
  wordWrapEnabled: boolean;
  onUpdate: (update: import("@codemirror/view").ViewUpdate) => void;
}): EditorState {
  return EditorState.create({
    doc: options.doc,
    extensions: [
      // Writing-focused markdown behaviour comes first so Enter continues
      // lists and Backspace removes markup before falling back to defaults.
      Prec.high(
        keymap.of([
          { key: "Enter", run: insertNewlineContinueMarkup },
          { key: "Backspace", run: deleteMarkupBackward },
        ]),
      ),
      closeBrackets(),
      history(),
      drawSelection(),
      dropCursor(),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSpecialChars(),
      scrollPastEnd(),
      indentOnInput(),
      bracketMatching(),
      autocompletion(),
      highlightSelectionMatches(),
      search({ top: true }),
      markdown({ base: markdownLanguage, addKeymap: false }),
      syntaxHighlighting(evergreenHighlight),
      placeholder(PLACEHOLDER_TEXT),
      keymap.of([
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        indentWithTab,
      ]),
      editorCompartments.lineNumbers.of(
        lineNumbersExtension(options.lineNumbersEnabled),
      ),
      editorCompartments.wordWrap.of(
        wordWrapExtension(options.wordWrapEnabled),
      ),
      EditorView.updateListener.of(options.onUpdate),
      EditorView.contentAttributes.of({
        "aria-label": "Markdown editor",
        spellcheck: "true",
        autocorrect: "on",
        autocapitalize: "sentences",
      }),
    ],
  });
}
