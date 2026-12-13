/**
 * Geometry helpers for content-aware scroll synchronisation.
 *
 * A `ScrollAnchor` ties one rendered block (a paragraph, list item, code
 * block, table row, …) to the Markdown source lines that produced it. Both
 * panes can then be mapped onto the shared coordinate that actually matters —
 * the source line — instead of onto their own scroll percentage.
 *
 * Line numbers are fractional: `3.5` means "halfway down source line 3", which
 * is exactly what a scroll position between two rendered lines corresponds to.
 * A block that starts on line `s` and ends on line `e` therefore covers the
 * half-open range `[s, e + 1)`: its last line still occupies vertical space
 * after the coordinate `e`.
 *
 * All offsets are expressed in *content space*: pixels from the top edge of
 * the rendered content, independent of the current scroll position. Callers
 * add their pane's content origin when writing `scrollTop`.
 */
export interface ScrollAnchor {
  /** First source line (1-based) that produced this block. */
  startLine: number;
  /** Last source line (1-based) that produced this block. */
  endLine: number;
  /** Distance from the content origin to the block's top edge, in pixels. */
  top: number;
  /** Rendered height of the block, in pixels. */
  height: number;
}

/** Lines a block occupies, counting the last line as still in progress. */
function spanOf(anchor: ScrollAnchor): number {
  return Math.max(1, anchor.endLine - anchor.startLine + 1);
}

function heightOf(anchor: ScrollAnchor): number {
  return Math.max(1, anchor.height);
}

/** Fractional line just past the block (its first no-longer-covered line). */
function lineAfter(anchor: ScrollAnchor): number {
  return anchor.endLine + 1;
}

function clampFraction(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Maps a fractional line inside a block onto the block's rendered height. */
function offsetWithin(anchor: ScrollAnchor, line: number): number {
  return (
    anchor.top + ((line - anchor.startLine) / spanOf(anchor)) * heightOf(anchor)
  );
}

/**
 * Finds the most specific anchor covering `line`. Nested blocks (a list item
 * inside a list, a paragraph inside a quote) overlap, and the innermost one
 * gives the tightest interpolation.
 */
function innermostAnchorAtLine(
  anchors: ScrollAnchor[],
  line: number,
): ScrollAnchor | null {
  let best: ScrollAnchor | null = null;
  let bestSpan = Number.POSITIVE_INFINITY;
  for (const anchor of anchors) {
    if (anchor.startLine <= line && line < lineAfter(anchor)) {
      const span = spanOf(anchor);
      if (span < bestSpan) {
        best = anchor;
        bestSpan = span;
      }
    }
  }
  return best;
}

/** Pairs of neighbouring blocks around a position that no block covers. */
function surroundingAnchors(
  anchors: ScrollAnchor[],
  line: number,
): { previous: ScrollAnchor | null; next: ScrollAnchor | null } {
  let previous: ScrollAnchor | null = null;
  let next: ScrollAnchor | null = null;
  for (const anchor of anchors) {
    if (
      lineAfter(anchor) <= line &&
      (!previous || anchor.endLine > previous.endLine)
    ) {
      previous = anchor;
    }
    if (
      anchor.startLine > line &&
      (!next || anchor.startLine < next.startLine)
    ) {
      next = anchor;
    }
  }
  return { previous, next };
}

/**
 * Content offset that corresponds to a (possibly fractional) source line.
 *
 * Fractional lines are used on purpose: the editor can report "two and a half
 * lines down", which lets the preview move continuously through the middle of
 * a long block instead of jumping from block to block.
 */
export function offsetForLine(anchors: ScrollAnchor[], line: number): number {
  if (anchors.length === 0) return 0;

  const containing = innermostAnchorAtLine(anchors, line);
  if (containing) return offsetWithin(containing, line);

  const { previous, next } = surroundingAnchors(anchors, line);

  // Blank source lines between two blocks: spread the rendered gap (margins,
  // collapsed spacing) across the lines that produced it.
  if (previous && next) {
    const from = previous.top + previous.height;
    const fromLine = lineAfter(previous);
    const gap = Math.max(1, next.startLine - fromLine);
    const fraction = clampFraction((line - fromLine) / gap);
    return from + fraction * (next.top - from);
  }

  // Before the first block or after the last one: continue the nearest
  // block's own slope so leading/trailing blank lines stay continuous.
  if (next) return offsetWithin(next, line);
  if (previous) return offsetWithin(previous, line);

  return 0;
}

/**
 * Inverse of {@link offsetForLine}: the fractional source line rendered at the
 * given content offset.
 */
export function lineForOffset(anchors: ScrollAnchor[], offset: number): number {
  if (anchors.length === 0) return 1;

  let best: ScrollAnchor | null = null;
  let bestSpan = Number.POSITIVE_INFINITY;
  for (const anchor of anchors) {
    if (offset >= anchor.top && offset < anchor.top + anchor.height) {
      const span = spanOf(anchor);
      if (span < bestSpan) {
        best = anchor;
        bestSpan = span;
      }
    }
  }
  if (best) {
    return (
      best.startLine + ((offset - best.top) / heightOf(best)) * spanOf(best)
    );
  }

  let previous: ScrollAnchor | null = null;
  let next: ScrollAnchor | null = null;
  for (const anchor of anchors) {
    const bottom = anchor.top + anchor.height;
    if (bottom <= offset) {
      const previousBottom = previous
        ? previous.top + previous.height
        : Number.NEGATIVE_INFINITY;
      if (bottom > previousBottom) previous = anchor;
    }
    if (anchor.top >= offset) {
      if (!next || anchor.top < next.top) next = anchor;
    }
  }

  // Between two blocks: the margins collapsed between them carry no source
  // line of their own, so spread the surrounding lines across the gap.
  if (previous && next) {
    const from = previous.top + previous.height;
    const fromLine = lineAfter(previous);
    const gapPx = Math.max(1, next.top - from);
    const gapLines = Math.max(0, next.startLine - fromLine);
    const fraction = clampFraction((offset - from) / gapPx);
    return fromLine + fraction * gapLines;
  }

  // Beyond either end: continue the nearest block's own slope.
  if (next) {
    return (
      next.startLine + ((offset - next.top) / heightOf(next)) * spanOf(next)
    );
  }
  if (previous) {
    return (
      previous.startLine +
      ((offset - previous.top) / heightOf(previous)) * spanOf(previous)
    );
  }

  return 1;
}
