import { useEffect } from "react";
import { settleUnsavedChoice, useUnsavedPromptStore } from "@/state/prompt";
import { HollySprig } from "@/components/decorations";

export function UnsavedDialog() {
  const open = useUnsavedPromptStore((state) => state.open);
  const fileName = useUnsavedPromptStore((state) => state.fileName);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        settleUnsavedChoice("cancel");
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex animate-fade-in items-center justify-center px-6"
      style={{
        backgroundColor: "color-mix(in srgb, #10130f 34%, transparent)",
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Unsaved changes"
        className="w-full max-w-[420px] animate-rise-in overflow-hidden rounded-2xl border border-line bg-main shadow-[var(--shadow-pop)]"
      >
        <div className="px-6 pb-5 pt-6">
          <div className="mb-3 flex items-center gap-2">
            <HollySprig
              size={16}
              opacity={0.75}
            />
            <h2 className="text-[13.5px] font-semibold text-ink">
              Save changes?
            </h2>
          </div>
          <p className="text-[12.5px] leading-relaxed text-muted">
            Your edits to{" "}
            <span className="text-ink">{fileName || "this document"}</span>{" "}
            haven't been saved. If you don't save them, they will be lost.
          </p>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line bg-surface px-5 py-3">
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => settleUnsavedChoice("cancel")}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => settleUnsavedChoice("discard")}
          >
            Don't Save
          </button>
          <button
            type="button"
            className="btn btn-primary"
            autoFocus
            onClick={() => settleUnsavedChoice("save")}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
