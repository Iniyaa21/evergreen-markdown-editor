import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { EditorPane } from "./EditorPane";
import { PreviewPane } from "@/preview/PreviewPane";
import { useSyncScroll } from "@/hooks/useSyncScroll";
import { cx } from "@/lib/utils";
import { SPLIT_LIMITS, useUiStore } from "@/state/ui";

const KEYBOARD_STEP = 0.02;

/**
 * Both columns declare `min-width: 300px`, so the divider must stop before
 * either one is pushed below it. Otherwise the CSS constraint silently wins
 * over the pointer, the divider stops tracking the cursor and the layout
 * jumps once the ratio crosses the threshold.
 */
const MIN_COLUMN_PX = 300;
/** The editor column loses 3px to the 6px separator's left half. */
const DIVIDER_OFFSET_PX = 3;

const clamp = (value: number, min: number, max: number) =>
  min > max ? (min + max) / 2 : Math.min(max, Math.max(min, value));

/** Ratio limits that keep both columns above their CSS minimum width. */
function ratioBounds(width: number) {
  if (width <= 0) return { min: SPLIT_LIMITS.min, max: SPLIT_LIMITS.max };
  const reserved = (MIN_COLUMN_PX + DIVIDER_OFFSET_PX) / width;
  const min = Math.max(SPLIT_LIMITS.min, reserved);
  const max = Math.min(SPLIT_LIMITS.max, 1 - reserved);
  return { min, max };
}

const widthForRatio = (ratio: number) =>
  `calc(${(ratio * 100).toFixed(3)}% - 3px)`;

interface DragSession {
  pointerId: number;
  /** Container geometry, measured once per gesture (refreshed on window resize). */
  left: number;
  width: number;
  min: number;
  max: number;
  /** Latest pointer position; rendered at most once per animation frame. */
  clientX: number;
  /** Ratio currently written to the DOM. */
  ratio: number;
  /** A plain click on the separator must not nudge the layout. */
  moved: boolean;
  frame: number;
}

export function SplitView() {
  const splitRatio = useUiStore((state) => state.splitRatio);
  const editorVisible = useUiStore((state) => state.editorVisible);
  const previewVisible = useUiStore((state) => state.previewVisible);
  const setSplitRatio = useUiStore((state) => state.setSplitRatio);

  const containerRef = useRef<HTMLDivElement>(null);
  const editorColumnRef = useRef<HTMLDivElement>(null);
  const separatorRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const detachRef = useRef<(() => void) | null>(null);
  const [dragging, setDragging] = useState(false);

  // Only the split layout has two scrollable columns to keep in step.
  useSyncScroll(containerRef, editorVisible && previewVisible);

  // Never leave listeners or a forced cursor behind if the view unmounts.
  useEffect(() => () => detachRef.current?.(), []);

  /**
   * Writes the split straight to the DOM. During a drag this is the only work
   * performed per frame — no React state, no re-render, no store persistence.
   */
  const paintRatio = useCallback((ratio: number) => {
    const column = editorColumnRef.current;
    if (column) column.style.width = widthForRatio(ratio);
    separatorRef.current?.setAttribute(
      "aria-valuenow",
      String(Math.round(ratio * 100)),
    );
  }, []);

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const container = containerRef.current;
    if (!container || dragRef.current) return;

    // The container's border box does not change while the split moves, so
    // measure it once. Reading it per pointer move would force the browser to
    // lay the whole document out again on every single event.
    const rect = container.getBoundingClientRect();
    if (rect.width === 0) return;

    event.preventDefault();

    const bounds = ratioBounds(rect.width);
    const session: DragSession = {
      pointerId: event.pointerId,
      left: rect.left,
      width: rect.width,
      min: bounds.min,
      max: bounds.max,
      clientX: event.clientX,
      ratio: clamp(splitRatio, bounds.min, bounds.max),
      moved: false,
      frame: 0,
    };
    dragRef.current = session;
    setDragging(true);

    const flush = () => {
      session.frame = 0;
      if (dragRef.current !== session || session.width === 0) return;
      const ratio = clamp(
        (session.clientX - session.left) / session.width,
        session.min,
        session.max,
      );
      if (ratio === session.ratio) return;
      session.ratio = ratio;
      paintRatio(ratio);
    };

    // Pointer events can fire several times per frame; coalesce them so the
    // DOM is written exactly once per animation frame.
    const schedule = () => {
      if (!session.frame) session.frame = window.requestAnimationFrame(flush);
    };

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== session.pointerId) return;
      session.clientX = moveEvent.clientX;
      session.moved = true;
      schedule();
    };

    const onResize = () => {
      if (dragRef.current !== session || !container) return;
      const next = container.getBoundingClientRect();
      if (next.width === 0) return;
      const nextBounds = ratioBounds(next.width);
      session.left = next.left;
      session.width = next.width;
      session.min = nextBounds.min;
      session.max = nextBounds.max;
      session.ratio = clamp(session.ratio, session.min, session.max);
      if (session.moved) schedule();
    };

    const detach = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("resize", onResize);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousSelect;
      if (session.frame) {
        window.cancelAnimationFrame(session.frame);
        session.frame = 0;
      }
      dragRef.current = null;
      detachRef.current = null;
      setDragging(false);
    };

    const finish = (upEvent: PointerEvent) => {
      if (upEvent.type === "pointerup") {
        if (upEvent.pointerId !== session.pointerId) return;
        session.clientX = upEvent.clientX;
      }
      if (session.frame) {
        window.cancelAnimationFrame(session.frame);
        session.frame = 0;
      }
      // Apply the last position immediately so a quick flick is never lost.
      if (session.moved) flush();
      detach();

      // One state commit — and therefore one localStorage write — per gesture.
      if (
        session.moved &&
        Math.abs(session.ratio - useUiStore.getState().splitRatio) > 1e-6
      ) {
        setSplitRatio(session.ratio);
      }
    };

    const previousCursor = document.body.style.cursor;
    const previousSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    detachRef.current = detach;
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("resize", onResize);
  };

  const onSeparatorKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const width = containerRef.current?.getBoundingClientRect().width ?? 0;
      const { min, max } = ratioBounds(width);
      const delta = event.key === "ArrowLeft" ? -KEYBOARD_STEP : KEYBOARD_STEP;
      setSplitRatio(clamp(useUiStore.getState().splitRatio + delta, min, max));
    } else if (event.key === "Home") {
      event.preventDefault();
      useUiStore.getState().resetSplit();
    }
  };

  if (editorVisible && previewVisible) {
    return (
      <div
        ref={containerRef}
        className="flex h-full min-h-0 w-full"
      >
        <div
          ref={editorColumnRef}
          className="h-full min-w-[300px] overflow-hidden"
          style={{ width: widthForRatio(splitRatio) }}
        >
          <EditorPane />
        </div>

        <div
          ref={separatorRef}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize editor and preview"
          aria-valuemin={22}
          aria-valuemax={78}
          aria-valuenow={Math.round(splitRatio * 100)}
          tabIndex={0}
          onPointerDown={startDrag}
          onDoubleClick={() => useUiStore.getState().resetSplit()}
          onKeyDown={onSeparatorKeyDown}
          className="group relative z-10 w-[6px] flex-none touch-none cursor-col-resize outline-none"
          title="Drag to resize · double-click to reset"
        >
          <div
            className={cx(
              "absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors duration-150",
              dragging
                ? "bg-evergreen"
                : "bg-line group-hover:bg-[var(--border-strong)] group-focus-visible:bg-evergreen",
            )}
          />
        </div>

        <div className="h-full min-w-[300px] flex-1 overflow-hidden">
          <PreviewPane />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full">
      {editorVisible ? (
        <div className="h-full w-full">
          <EditorPane />
        </div>
      ) : (
        <PreviewPane />
      )}
    </div>
  );
}
