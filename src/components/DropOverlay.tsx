import { SnowMotif } from "@/components/decorations";

export function DropOverlay() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-[60] flex animate-fade-in items-center justify-center backdrop-blur-[1.5px]"
      style={{
        backgroundColor: "color-mix(in srgb, var(--bg-main) 78%, transparent)",
      }}
    >
      <div
        className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-14 py-10 text-center"
        style={{
          borderColor:
            "color-mix(in srgb, var(--accent-green) 55%, transparent)",
        }}
      >
        <SnowMotif
          size={30}
          className="text-evergreen opacity-70"
        />
        <p className="font-preview text-[17px] text-ink">Drop to open</p>
        <p className="text-[12px] text-muted">
          Only Markdown documents can be opened
        </p>
      </div>
    </div>
  );
}
