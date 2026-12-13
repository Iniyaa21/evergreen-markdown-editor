import { useEffect } from "react";
import type { RefObject } from "react";
import type { EditorView } from "@codemirror/view";
import { editorRegistry } from "@/editor/registry";
import {
  lineForOffset,
  offsetForLine,
  type ScrollAnchor,
} from "@/lib/scrollAnchors";
import { useUiStore } from "@/state/ui";

const EDITOR_SCROLLER_SELECTOR = ".cm-scroller";
const PREVIEW_SCROLLER_SELECTOR = "[data-preview-scroller]";
const PREVIEW_CONTENT_SELECTOR = "[data-preview-content]";
const ANCHOR_SELECTOR = "[data-src-start]";

/** Programmatic scrolls smaller than this are not worth emitting. */
const WRITE_EPSILON = 0.5;
/** How closely a scroll event must match a write to count as its echo. */
const ECHO_TOLERANCE = 2;
/** How long a programmatic write may take to echo back as a scroll event. */
const ECHO_WINDOW_MS = 200;
/** Re-renders can move scrollTop by themselves (scroll anchoring); ignore them. */
const LAYOUT_QUIET_MS = 300;
/** Distance from an edge at which the other pane is pinned to its own edge. */
const EDGE_SNAP_PX = 1.5;

interface Echo {
  element: HTMLElement;
  value: number;
  at: number;
}

const maxScrollTop = (element: HTMLElement) =>
  Math.max(0, element.scrollHeight - element.clientHeight);

/**
 * Scroll offset at which CodeMirror's content coordinate `0` sits.
 *
 * CodeMirror reports line positions relative to its content, while the theme
 * gives `.cm-scroller` vertical padding of its own. Translating between the
 * two is a constant shift, measured here from the live geometry so it stays
 * correct for any theme, font size or split width.
 */
function editorContentOrigin(view: EditorView): number {
  const scroller = view.scrollDOM;
  return (
    view.contentDOM.getBoundingClientRect().top +
    view.documentPadding.top -
    scroller.getBoundingClientRect().top +
    scroller.scrollTop
  );
}

/** Fractional source line rendered at the given content height. */
function editorLineAt(view: EditorView, offset: number): number {
  const doc = view.state.doc;
  const block = view.lineBlockAtHeight(offset);
  const height = Math.max(1, block.bottom - block.top);
  const startLine = doc.lineAt(block.from).number;
  const endLine = Math.max(startLine + 1, doc.lineAt(block.to).number);
  return startLine + ((offset - block.top) / height) * (endLine - startLine);
}

/** Content height at which the given (fractional) source line is rendered. */
function editorOffsetForLine(view: EditorView, line: number): number {
  const doc = view.state.doc;
  const lineNumber = Math.min(doc.lines, Math.max(1, Math.floor(line)));
  const block = view.lineBlockAt(doc.line(lineNumber).from);
  const height = Math.max(1, block.bottom - block.top);
  const startLine = doc.lineAt(block.from).number;
  const endLine = Math.max(startLine + 1, doc.lineAt(block.to).number);
  return block.top + ((line - startLine) / (endLine - startLine)) * height;
}

/** Source line ranges of the blocks currently rendered in the preview. */
function measureAnchors(scroller: HTMLElement): ScrollAnchor[] {
  const content = scroller.querySelector<HTMLElement>(PREVIEW_CONTENT_SELECTOR);
  if (!content) return [];

  const contentTop = content.getBoundingClientRect().top;
  const anchors: ScrollAnchor[] = [];

  for (const element of content.querySelectorAll<HTMLElement>(
    ANCHOR_SELECTOR,
  )) {
    const startLine = Number(element.dataset.srcStart);
    const endLine = Number(element.dataset.srcEnd);
    if (!Number.isFinite(startLine)) continue;
    const rect = element.getBoundingClientRect();
    if (rect.height <= 0) continue;
    anchors.push({
      startLine,
      endLine: Number.isFinite(endLine)
        ? Math.max(startLine, endLine)
        : startLine,
      top: rect.top - contentTop,
      height: rect.height,
    });
  }

  return anchors;
}

/** Scroll offset of the preview content's top edge within its scroller. */
function previewContentOrigin(scroller: HTMLElement): number | null {
  const content = scroller.querySelector<HTMLElement>(PREVIEW_CONTENT_SELECTOR);
  if (!content) return null;
  return (
    content.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top +
    scroller.scrollTop
  );
}

/**
 * Keeps the editor and preview columns aligned whenever "Sync scroll" is on.
 *
 * Scroll percentages are not used for the alignment itself: a paragraph that
 * wraps onto four lines, a fenced code block, an image, or a table renders at
 * a height unrelated to its line count, so equal percentages quickly drift
 * apart. Instead the preview exposes the source line range of every rendered
 * block (`data-src-start` / `data-src-end`) and the two panes are mapped
 * through that shared coordinate:
 *
 *  - editor → preview: the fractional line at the top of the editor viewport
 *    is looked up in the block table and converted into a content offset;
 *  - preview → editor: the block at the top of the preview is converted back
 *    into a fractional source line, which CodeMirror resolves to an offset.
 *
 * Interpolation inside a block uses that block's own rendered height, so a
 * long list or table still tracks its source line by line. Programmatic
 * writes are recorded and their echoes ignored, and scroll events caused by a
 * re-render (rather than by the user) are dropped, so the panes cannot drive
 * each other in a loop or jitter.
 */
export function useSyncScroll(
  containerRef: RefObject<HTMLElement>,
  active: boolean,
) {
  const syncScroll = useUiStore((state) => state.syncScroll);

  useEffect(() => {
    if (!syncScroll || !active) return;

    const container = containerRef.current;
    if (!container) return;

    const editorScroller = container.querySelector<HTMLElement>(
      EDITOR_SCROLLER_SELECTOR,
    );
    const previewScroller = container.querySelector<HTMLElement>(
      PREVIEW_SCROLLER_SELECTOR,
    );
    if (!editorScroller || !previewScroller) return;

    const now = () => performance.now();

    let frame = 0;
    let pendingSource: HTMLElement | null = null;

    // Values written programmatically, awaiting their scroll event.
    let echoes: Echo[] = [];

    // Cached preview block table; rebuilt after any layout or content change.
    let anchors: ScrollAnchor[] = [];
    let anchorsDirty = true;

    let lastLayoutChange = Number.NEGATIVE_INFINITY;
    let previewIntentAt = Number.NEGATIVE_INFINITY;

    const refreshAnchors = () => {
      if (!anchorsDirty) return;
      anchorsDirty = false;
      anchors = measureAnchors(previewScroller);
    };

    const recordEcho = (element: HTMLElement) => {
      const at = now();
      echoes = echoes.filter((echo) => at - echo.at < ECHO_WINDOW_MS);
      echoes.push({ element, value: element.scrollTop, at });
      if (echoes.length > 6) echoes.shift();
    };

    const write = (element: HTMLElement, value: number) => {
      const target = Math.min(maxScrollTop(element), Math.max(0, value));
      if (Math.abs(element.scrollTop - target) < WRITE_EPSILON) return;
      element.scrollTop = target;
      recordEcho(element);
    };

    /** Places the preview where the editor's top visible line is rendered. */
    const syncFromEditor = (): boolean => {
      const view = editorRegistry.get();
      if (!view) return false;
      const origin = previewContentOrigin(previewScroller);
      if (origin === null) return false;

      const inset = editorContentOrigin(view);
      const offset = editorScroller.scrollTop - inset;

      // Still above the first line: both panes cross their own top padding
      // together, so the first block reaches the top edge of each pane at the
      // same moment instead of the preview jumping down by its top inset.
      if (offset < 0 && inset > 0) {
        const fraction = Math.min(1, (offset + inset) / inset);
        write(previewScroller, fraction * origin);
        return true;
      }

      refreshAnchors();
      if (anchors.length === 0) return false;

      const line = editorLineAt(view, offset);
      write(previewScroller, origin + offsetForLine(anchors, line));
      return true;
    };

    /** Scrolls the editor to the line rendered at the preview's top edge. */
    const syncFromPreview = (): boolean => {
      const view = editorRegistry.get();
      if (!view) return false;
      const origin = previewContentOrigin(previewScroller);
      if (origin === null) return false;

      const offset = previewScroller.scrollTop - origin;
      const inset = editorContentOrigin(view);

      // Mirror image of the top padding handling above.
      if (offset < 0 && origin > 0) {
        const fraction = Math.min(1, (offset + origin) / origin);
        write(editorScroller, fraction * inset);
        return true;
      }

      refreshAnchors();
      if (anchors.length === 0) return false;

      const line = lineForOffset(anchors, offset);
      write(editorScroller, inset + editorOffsetForLine(view, line));
      return true;
    };

    /** Last resort when CodeMirror is not available (or shows no blocks). */
    const fallbackToRatio = (source: HTMLElement) => {
      const target =
        source === editorScroller ? previewScroller : editorScroller;
      const sourceMax = maxScrollTop(source);
      const ratio =
        sourceMax > 0
          ? Math.min(1, Math.max(0, source.scrollTop / sourceMax))
          : 0;
      write(target, ratio * maxScrollTop(target));
    };

    const flush = () => {
      frame = 0;
      const source = pendingSource;
      pendingSource = null;
      if (!source) return;

      const target =
        source === editorScroller ? previewScroller : editorScroller;
      const sourceTop = source.scrollTop;
      const sourceMax = maxScrollTop(source);

      // The panes reserve different trailing space (caret room in the editor,
      // reading room in the preview), so the extremes are pinned explicitly.
      if (sourceTop <= EDGE_SNAP_PX) {
        write(target, 0);
        return;
      }
      if (sourceMax - sourceTop <= EDGE_SNAP_PX) {
        write(target, maxScrollTop(target));
        return;
      }

      const handled =
        source === editorScroller ? syncFromEditor() : syncFromPreview();
      if (!handled) fallbackToRatio(source);
    };

    const onScroll = (event: Event) => {
      const element = event.currentTarget as HTMLElement;
      const at = now();

      // The scroll event our own write produces — not a user gesture.
      const echoIndex = echoes.findIndex(
        (echo) =>
          echo.element === element &&
          at - echo.at < ECHO_WINDOW_MS &&
          Math.abs(element.scrollTop - echo.value) <= ECHO_TOLERANCE,
      );
      if (echoIndex >= 0) {
        echoes.splice(echoIndex, 1);
        return;
      }

      // Re-rendering the preview can move its scroll offset on its own (scroll
      // anchoring). Without a recent user gesture on that pane, such a move
      // must not drag the editor along with it.
      if (
        element === previewScroller &&
        at - lastLayoutChange < LAYOUT_QUIET_MS &&
        at - previewIntentAt > LAYOUT_QUIET_MS
      ) {
        return;
      }

      // Coalesce bursts of scroll events into a single write per frame.
      pendingSource = element;
      if (!frame) frame = window.requestAnimationFrame(flush);
    };

    const markPreviewIntent = () => {
      previewIntentAt = now();
    };

    const markLayoutChange = () => {
      lastLayoutChange = now();
      anchorsDirty = true;
    };

    editorScroller.addEventListener("scroll", onScroll, { passive: true });
    previewScroller.addEventListener("scroll", onScroll, { passive: true });

    // Only gestures on the preview itself justify moving the editor while the
    // preview's content is being re-rendered under the user.
    previewScroller.addEventListener("wheel", markPreviewIntent, {
      passive: true,
    });
    previewScroller.addEventListener("pointerdown", markPreviewIntent, {
      passive: true,
    });
    previewScroller.addEventListener("touchstart", markPreviewIntent, {
      passive: true,
    });

    // Rebuild the block table whenever the preview's DOM or size changes:
    // typing, font loading, images resolving and the split resizing all move
    // blocks around.
    const mutationObserver =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(markLayoutChange);
    mutationObserver?.observe(previewScroller, {
      childList: true,
      subtree: true,
      characterData: true,
      // The preview rewrites block line ranges after memoised chunks render,
      // which can change the editor/preview mapping without touching the DOM
      // tree or its geometry.
      attributes: true,
      attributeFilter: ["data-src-start", "data-src-end"],
    });

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(markLayoutChange);
    const previewWrapper = previewScroller.firstElementChild;
    if (previewWrapper) resizeObserver?.observe(previewWrapper);

    window.addEventListener("resize", markLayoutChange);
    void document.fonts?.ready.then(markLayoutChange);

    return () => {
      editorScroller.removeEventListener("scroll", onScroll);
      previewScroller.removeEventListener("scroll", onScroll);
      previewScroller.removeEventListener("wheel", markPreviewIntent);
      previewScroller.removeEventListener("pointerdown", markPreviewIntent);
      previewScroller.removeEventListener("touchstart", markPreviewIntent);
      window.removeEventListener("resize", markLayoutChange);
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [active, containerRef, syncScroll]);
}
