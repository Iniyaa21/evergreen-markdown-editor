import { AlertCircle, Check } from "lucide-react";
import { cx } from "@/lib/utils";
import { useToastStore } from "@/state/toast";

export function Toast() {
  const visible = useToastStore((state) => state.visible);
  const message = useToastStore((state) => state.message);
  const tone = useToastStore((state) => state.tone);

  return (
    <div
      aria-live="polite"
      className={cx(
        "pointer-events-none fixed bottom-[38px] left-1/2 z-50 -translate-x-1/2 transition-all duration-200 ease-gentle",
        visible ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0",
      )}
    >
      <div className="flex items-center gap-2 rounded-full border border-line bg-main px-3.5 py-[7px] text-[12px] text-ink shadow-[var(--shadow-soft)]">
        {tone === "error" ? (
          <AlertCircle
            size={13}
            className="flex-none text-accent"
          />
        ) : tone === "success" ? (
          <Check
            size={13}
            className="flex-none text-evergreen"
          />
        ) : null}
        <span className="max-w-[52ch] truncate">{message}</span>
      </div>
    </div>
  );
}
