import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { EditorPane } from "./EditorPane";
import { PreviewPane } from "@/preview/PreviewPane";
import { useSyncScroll } from "@/hooks/useSyncScroll";
import { cx } from "@/lib/utils";
import { useUiStore } from "@/state/ui";

const KEYBOARD_STEP = 0.02;

export function SplitView() {
  const splitRatio = useUiStore((state) => state.splitRatio);
  const editorVisible = useUiStore((state) => state.editorVisible);
  const previewVisible = useUiStore((state) => state.previewVisible);
  const setSplitRatio = useUiStore((state) => state.setSplitRatio);

  const containerRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  // Only the split layout has two scrollable columns to keep in step.
  useSyncScroll(containerRef, editorVisible && previewVisible);

  const updateFromPointer = useCallback(
    (clientX: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0) return;
      setSplitRatio((clientX - rect.left) / rect.width);
    },
    [setSplitRatio],
  );

  useEffect(() => {
    if (!dragging) return;

    const onMove = (event: PointerEvent) => updateFromPointer(event.clientX);
    const onUp = () => setDragging(false);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);

    const previousCursor = document.body.style.cursor;
    const previousSelect = document.body.style.userSelect;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousSelect;
    };
  }, [dragging, updateFromPointer]);

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(true);
  };

  const onSeparatorKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setSplitRatio(splitRatio - KEYBOARD_STEP);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setSplitRatio(splitRatio + KEYBOARD_STEP);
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
          className="h-full min-w-[300px] overflow-hidden"
          style={{ width: `calc(${(splitRatio * 100).toFixed(3)}% - 3px)` }}
        >
          <EditorPane />
        </div>

        <div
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
          className="group relative z-10 w-[6px] flex-none cursor-col-resize outline-none"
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
