import { useEffect } from "react";
import { settleConfirmation, useConfirmStore } from "@/state/prompt";
import { cx } from "@/lib/utils";

export function ConfirmDialog() {
  const { open, title, body, confirmLabel, cancelLabel, tone } =
    useConfirmStore();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        settleConfirmation(false);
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
        aria-label={title}
        className="w-full max-w-[440px] animate-rise-in overflow-hidden rounded-2xl border border-line bg-main shadow-[var(--shadow-pop)]"
      >
        <div className="px-6 pb-5 pt-6">
          <h2 className="mb-2 text-[13.5px] font-semibold text-ink">{title}</h2>
          <p className="text-[12.5px] leading-relaxed text-muted">{body}</p>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line bg-surface px-5 py-3">
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => settleConfirmation(false)}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            autoFocus
            className={cx(
              "btn",
              tone === "danger" ? "btn-danger" : "btn-primary",
            )}
            onClick={() => settleConfirmation(true)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
