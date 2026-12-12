import { useMemo } from "react";

/* ------------------------------------------------------------------ *
 * Evergreen mark — a small fir tree with a single red star.
 * ------------------------------------------------------------------ */

export function EvergreenMark({
  size = 20,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      fill="none"
    >
      <path
        d="M12 3.7 9.2 7.6h5.6L12 3.7Z"
        fill="var(--accent-green)"
      />
      <path
        d="M12 6.6 8.2 11.7h7.6L12 6.6Z"
        fill="var(--accent-green)"
      />
      <path
        d="M12 9.9 6.9 16.1h10.2L12 9.9Z"
        fill="var(--accent-green)"
      />
      <path
        d="M12 16.1v3.8"
        stroke="var(--accent-green)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle
        cx="12"
        cy="2.7"
        r="1.05"
        fill="var(--accent-red)"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * Holly sprig — used sparingly next to the branding.
 * ------------------------------------------------------------------ */

export function HollySprig({
  size = 16,
  className,
  opacity = 0.9,
}: {
  size?: number;
  className?: string;
  opacity?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      style={{ opacity }}
      aria-hidden="true"
      fill="none"
    >
      <path
        d="M12 21V12.6"
        stroke="var(--accent-green)"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path
        d="M12 16.1C10 13.3 7.4 12.3 4.4 12.9c.9 3 3.6 4.4 7.6 3.2Z"
        fill="var(--accent-green)"
      />
      <path
        d="M12 16.1c2-2.8 4.6-3.8 7.6-3.2-.9 3-3.6 4.4-7.6 3.2Z"
        fill="var(--accent-green)"
      />
      <circle
        cx="9.3"
        cy="19"
        r="1.3"
        fill="var(--accent-red)"
      />
      <circle
        cx="12"
        cy="17.7"
        r="1.35"
        fill="var(--accent-red)"
      />
      <circle
        cx="14.7"
        cy="19"
        r="1.3"
        fill="var(--accent-red)"
      />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * Snowflake motif for empty states.
 * ------------------------------------------------------------------ */

export function SnowMotif({
  size = 26,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
    >
      <path d="M12 2.5v19M4.2 7l15.6 10M4.2 17 19.8 7" />
      <path d="M12 5.4 9.9 3.6M12 5.4l2.1-1.8M12 18.6l-2.1 1.8M12 18.6l2.1 1.8" />
      <path d="m6.1 5.6 2.6-.4M6.1 5.6l-.4 2.6M17.9 18.4l-2.6.4M17.9 18.4l.4-2.6" />
      <path d="m6.1 18.4 2.6.4M6.1 18.4l-.4-2.6M17.9 5.6l-2.6-.4M17.9 5.6l.4 2.6" />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * Garland — a restrained string of lights along the top of the window.
 * ------------------------------------------------------------------ */

const BULB_COUNT = 22;
const SAG_PERIODS = 6;
const MAX_SAG = 7;

const sagAt = (fraction: number) => {
  const phase = (fraction * SAG_PERIODS) % 1;
  return MAX_SAG * Math.sin(Math.PI * phase);
};

const BULB_COLORS = [
  "var(--accent-red)",
  "var(--accent-green)",
  "var(--bulb-gold)",
];

export function Garland({ animate }: { animate: boolean }) {
  const stringPath = useMemo(() => {
    const samples = 180;
    const points: string[] = [];
    for (let index = 0; index <= samples; index += 1) {
      const t = index / samples;
      points.push(`${(t * 1200).toFixed(1)},${(1 + sagAt(t)).toFixed(2)}`);
    }
    return `M${points.join(" L")}`;
  }, []);

  const bulbs = useMemo(
    () =>
      Array.from({ length: BULB_COUNT }, (_, index) => {
        const t = (index + 0.5) / BULB_COUNT;
        return {
          key: index,
          left: t * 100,
          top: 1 + sagAt(t),
          color: BULB_COLORS[index % BULB_COLORS.length],
          delay: `${((index * 7) % 11) * 0.45}s`,
        };
      }),
    [],
  );

  return (
    <div
      className="relative h-[13px] w-full select-none overflow-hidden"
      aria-hidden="true"
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1200 13"
        preserveAspectRatio="none"
        fill="none"
      >
        <path
          d={stringPath}
          stroke="var(--garland)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
          opacity="0.7"
        />
      </svg>
      {bulbs.map((bulb) => (
        <span
          key={bulb.key}
          className="absolute -translate-x-1/2"
          style={{ left: `${bulb.left}%`, top: bulb.top }}
        >
          <span
            className="mx-auto block h-[3px] w-px"
            style={{ background: "var(--garland)", opacity: 0.75 }}
          />
          <span
            className={`block h-[4px] w-[4px] rounded-full ${animate ? "animate-twinkle" : ""}`}
            style={{
              background: bulb.color,
              opacity: 0.62,
              boxShadow: `0 0 5px ${bulb.color}`,
              animationDelay: bulb.delay,
            }}
          />
        </span>
      ))}
    </div>
  );
}
