import { useMemo } from "react";
import { cx, measureText } from "@/lib/utils";
import { useCursorStore } from "@/state/cursor";
import { useDocumentStore, useIsDirty } from "@/state/document";

const pluralise = (count: number, noun: string) =>
  `${count.toLocaleString()} ${noun}${count === 1 ? "" : "s"}`;

export function StatusBar() {
  const content = useDocumentStore((state) => state.content);
  const path = useDocumentStore((state) => state.path);
  const saveState = useDocumentStore((state) => state.saveState);
  const lastError = useDocumentStore((state) => state.lastError);
  const isDirty = useIsDirty();
  const line = useCursorStore((state) => state.line);
  const column = useCursorStore((state) => state.column);
  const selectedChars = useCursorStore((state) => state.selectedChars);

  const metrics = useMemo(() => measureText(content), [content]);

  const statusLabel =
    saveState === "saving"
      ? "Saving…"
      : saveState === "error"
        ? "Save failed"
        : isDirty
          ? "Unsaved changes"
          : path
            ? "Saved"
            : "New document";

  return (
    <footer className="flex h-[26px] flex-none select-none items-center justify-between gap-4 border-t border-line bg-main px-4 text-[11px] text-muted">
      <div className="flex min-w-0 items-center gap-3">
        <span>{pluralise(metrics.words, "word")}</span>
        <span className="opacity-40">·</span>
        <span>{pluralise(metrics.characters, "character")}</span>
        <span className="opacity-40">·</span>
        <span className="hidden sm:inline">
          {metrics.readingMinutes} min read
        </span>
      </div>

      <div className="flex flex-none items-center gap-3">
        {selectedChars > 0 && (
          <>
            <span>{selectedChars.toLocaleString()} selected</span>
            <span className="opacity-40">·</span>
          </>
        )}
        <span className="tabular-nums">
          Ln {line}, Col {column}
        </span>
        <span className="opacity-40">·</span>
        <span>Markdown</span>
        <span className="opacity-40">·</span>
        <span
          className={cx(
            "inline-flex items-center gap-1.5",
            saveState === "error"
              ? "text-accent"
              : isDirty
                ? "text-accent"
                : "text-muted",
          )}
          title={lastError ?? statusLabel}
        >
          <span
            className={cx(
              "h-[5px] w-[5px] rounded-full",
              saveState === "error"
                ? "bg-accent"
                : isDirty
                  ? "bg-accent"
                  : path
                    ? "bg-evergreen"
                    : "bg-[var(--border-strong)]",
            )}
          />
          {statusLabel}
        </span>
      </div>
    </footer>
  );
}
