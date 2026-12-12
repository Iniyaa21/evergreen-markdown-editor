import { HighlightStyle } from "@codemirror/language";
import { tags } from "@lezer/highlight";

/**
 * Markdown syntax colours resolve through CSS custom properties, so switching
 * themes restyles the editor instantly without reconfiguring CodeMirror.
 */
export const evergreenHighlight = HighlightStyle.define([
  {
    tag: [
      tags.heading1,
      tags.heading2,
      tags.heading3,
      tags.heading4,
      tags.heading5,
      tags.heading6,
    ],
    color: "var(--syn-heading)",
    fontWeight: "600",
  },
  { tag: tags.heading1, fontSize: "1.3em", lineHeight: "1.5" },
  { tag: tags.heading2, fontSize: "1.18em" },
  { tag: tags.heading3, fontSize: "1.08em" },
  { tag: tags.heading4, fontSize: "1.02em" },

  { tag: tags.strong, color: "var(--editor-text)", fontWeight: "600" },
  { tag: tags.emphasis, color: "var(--syn-emphasis)", fontStyle: "italic" },
  {
    tag: tags.strikethrough,
    color: "var(--text-secondary)",
    textDecoration: "line-through",
  },
  { tag: [tags.link, tags.url], color: "var(--syn-link)" },
  { tag: tags.monospace, color: "var(--syn-code)" },
  { tag: tags.quote, color: "var(--syn-quote)", fontStyle: "italic" },

  { tag: tags.list, color: "var(--syn-marker)" },
  { tag: tags.contentSeparator, color: "var(--syn-marker)" },
  { tag: tags.processingInstruction, color: "var(--syn-comment)" },
  { tag: [tags.comment, tags.meta], color: "var(--syn-comment)" },

  {
    tag: [tags.keyword, tags.controlKeyword, tags.moduleKeyword],
    color: "var(--syn-keyword)",
  },
  { tag: [tags.string, tags.special(tags.string)], color: "var(--syn-string)" },
  {
    tag: [
      tags.number,
      tags.bool,
      tags.null,
      tags.atom,
      tags.integer,
      tags.float,
    ],
    color: "var(--syn-number)",
  },
  {
    tag: [tags.function(tags.variableName), tags.function(tags.propertyName)],
    color: "var(--syn-function)",
  },
  { tag: tags.variableName, color: "var(--editor-text)" },
  {
    tag: [tags.typeName, tags.className, tags.tagName],
    color: "var(--syn-type)",
  },
  { tag: [tags.attributeName, tags.propertyName], color: "var(--syn-type)" },
  {
    tag: [tags.operator, tags.punctuation, tags.bracket],
    color: "var(--syn-punct)",
  },
  { tag: tags.invalid, color: "var(--accent-red)" },
]);
