import { useEffect } from "react";
import type { RefObject } from "react";
import { useUiStore } from "@/state/ui";

const EDITOR_SCROLLER_SELECTOR = ".cm-scroller";
const PREVIEW_SCROLLER_SELECTOR = "[data-preview-scroller]";

/** Sub-pixel tolerance used to recognise our own programmatic scrolls. */
const ECHO_EPSILON = 1;
/** How long a programmatic scroll may be expected to echo back. */
const ECHO_TIMEOUT_MS = 120;

/**
 * Keeps the editor and preview columns at the same relative scroll position
 * whenever "Sync scroll" is enabled.
 *
 * The first column the user scrolls becomes the source of truth; the other is
 * moved programmatically to the equivalent fraction of its scrollable height.
 * Enabling the feature never moves either pane on its own — it simply starts
 * listening. Programmatic writes are recorded and their resulting scroll
 * events ignored so the two panes cannot drive each other in a loop.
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

    let pendingSource: HTMLElement | null = null;
    let frame = 0;

    // The scroll event we expect from our own write to the target pane.
    let echoElement: HTMLElement | null = null;
    let echoTop = 0;
    let echoToken = 0;
    let echoTimer = 0;

    const clearEcho = () => {
      echoElement = null;
      window.clearTimeout(echoTimer);
    };

    const flush = () => {
      frame = 0;
      const source = pendingSource;
      pendingSource = null;
      if (!source) return;

      const target =
        source === editorScroller ? previewScroller : editorScroller;

      const sourceMax = source.scrollHeight - source.clientHeight;
      const targetMax = target.scrollHeight - target.clientHeight;
      const ratio =
        sourceMax > 0
          ? Math.min(1, Math.max(0, source.scrollTop / sourceMax))
          : 0;
      const desired = Math.round(ratio * Math.max(0, targetMax));

      // Already aligned: writing would emit a pointless echo.
      if (Math.abs(target.scrollTop - desired) < ECHO_EPSILON) return;

      target.scrollTop = desired;

      echoElement = target;
      echoTop = target.scrollTop;
      const token = ++echoToken;
      window.clearTimeout(echoTimer);
      echoTimer = window.setTimeout(() => {
        // Only the most recent write may clear the echo marker.
        if (echoToken === token) echoElement = null;
      }, ECHO_TIMEOUT_MS);
    };

    const onScroll = (event: Event) => {
      const element = event.currentTarget as HTMLElement;

      // Our own programmatic write echoing back — not a user gesture.
      if (
        echoElement === element &&
        Math.abs(element.scrollTop - echoTop) < ECHO_EPSILON
      ) {
        clearEcho();
        return;
      }
      if (echoElement) clearEcho();

      // Coalesce bursts of scroll events into a single write per frame.
      pendingSource = element;
      if (!frame) frame = window.requestAnimationFrame(flush);
    };

    editorScroller.addEventListener("scroll", onScroll, { passive: true });
    previewScroller.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      editorScroller.removeEventListener("scroll", onScroll);
      previewScroller.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      window.clearTimeout(echoTimer);
    };
  }, [active, containerRef, syncScroll]);
}
