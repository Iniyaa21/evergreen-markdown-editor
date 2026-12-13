import { useEffect, useRef, useState } from "react";
import { useDocumentStore } from "@/state/document";

/**
 * Streams the document body to the preview at most once per animation frame.
 *
 * CodeMirror publishes every transaction to the document store synchronously,
 * which is important for dirty tracking, saving and session persistence. The
 * preview does not need to run for each of those transactions: several edits
 * (fast typing, IME composition, multi-cursor changes) often land within the
 * same frame, and rendering the Markdown tree more than once for them is pure
 * waste. Keeping the newest string in a ref and publishing it on the next
 * frame coalesces those bursts without ever waiting for typing to pause — the
 * preview is at most one frame behind the editor, rather than one debounce
 * timer behind it.
 */
export function usePreviewContent(): string {
  const [content, setContent] = useState(
    () => useDocumentStore.getState().content,
  );
  const latest = useRef(content);
  const frame = useRef(0);

  useEffect(() => {
    const publish = (next: string) => {
      setContent((previous) => (previous === next ? previous : next));
    };

    const flush = () => {
      frame.current = 0;
      publish(latest.current);
    };

    const schedule = () => {
      if (!frame.current) frame.current = window.requestAnimationFrame(flush);
    };

    // Catch up with anything that changed between the first render and the
    // subscription being attached (for example a session restore that lands
    // in the same tick as the initial mount).
    const current = useDocumentStore.getState().content;
    latest.current = current;
    publish(current);

    const unsubscribe = useDocumentStore.subscribe((state, previous) => {
      if (state.content === previous.content) return;
      latest.current = state.content;

      // Loading or creating a document changes the path and body together.
      // Publish immediately in that case so the preview never renders the old
      // text against the new document path while images resolve.
      if (state.path !== previous.path) {
        if (frame.current) {
          window.cancelAnimationFrame(frame.current);
          frame.current = 0;
        }
        publish(state.content);
        return;
      }

      schedule();
    });

    return () => {
      unsubscribe();
      if (frame.current) {
        window.cancelAnimationFrame(frame.current);
        frame.current = 0;
      }
    };
  }, []);

  return content;
}
