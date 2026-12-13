import type { ReactNode } from "react";
import { Check, ChevronDown, Minus, Plus } from "lucide-react";
import { cx } from "@/lib/utils";

/* ------------------------------------------------------------------ */

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

export function Switch({ checked, onChange, label }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative h-[21px] w-[36px] flex-none rounded-full transition-colors duration-150",
        checked ? "bg-evergreen" : "bg-[var(--border-strong)]",
      )}
    >
      <span
        className={cx(
          "absolute top-[2.5px] flex h-4 w-4 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-150 ease-out",
          checked ? "translate-x-[17px]" : "translate-x-[2.5px]",
        )}
      >
        {checked && (
          <Check
            size={9}
            strokeWidth={3}
            className="text-[var(--accent-green)]"
          />
        )}
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */

interface SegmentedProps<T extends string> {
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
  label: string;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex items-center gap-[3px] rounded-lg border border-line bg-surface p-[3px]"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cx(
              "inline-flex h-[26px] items-center gap-1.5 rounded-[6px] px-2.5 text-[12px] transition-colors duration-150",
              active
                ? "bg-editor text-ink shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-muted hover:text-ink",
            )}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */

interface SelectProps<T extends string | number> {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
  width?: number;
  disabled?: boolean;
}

export function Select<T extends string | number>({
  value,
  options,
  onChange,
  label,
  width = 156,
  disabled = false,
}: SelectProps<T>) {
  return (
    <div
      className="relative"
      style={{ width }}
    >
      <select
        aria-label={label}
        value={String(value)}
        disabled={disabled}
        onChange={(event) => {
          const matched = options.find(
            (option) => String(option.value) === event.target.value,
          );
          if (matched) onChange(matched.value);
        }}
        className={cx(
          "h-[28px] w-full appearance-none rounded-lg border border-line bg-editor pl-2.5 pr-7 text-[12px] text-ink outline-none transition-colors",
          disabled
            ? "cursor-not-allowed"
            : "cursor-pointer hover:border-[var(--border-strong)] focus-visible:border-evergreen",
        )}
      >
        {options.map((option) => (
          <option
            key={String(option.value)}
            value={String(option.value)}
          >
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={13}
        strokeWidth={1.8}
        className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-muted"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */

interface StepperProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  label: string;
  suffix?: string;
}

export function Stepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  suffix = "px",
}: StepperProps) {
  const clamp = (next: number) =>
    Math.min(max, Math.max(min, Number(next.toFixed(2))));
  return (
    <div className="inline-flex h-[28px] items-center rounded-lg border border-line bg-editor">
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => onChange(clamp(value - step))}
        disabled={value <= min}
        className="flex h-full w-7 items-center justify-center rounded-l-lg text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35"
      >
        <Minus
          size={12}
          strokeWidth={2}
        />
      </button>
      <span className="min-w-[49px] text-center text-[12px] tabular-nums text-ink">
        {value}
        {suffix}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => onChange(clamp(value + step))}
        disabled={value >= max}
        className="flex h-full w-7 items-center justify-center rounded-r-lg text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35"
      >
        <Plus
          size={12}
          strokeWidth={2}
        />
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  label: string;
}

export function Slider({
  value,
  min,
  max,
  step,
  onChange,
  label,
}: SliderProps) {
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-1 w-[132px] cursor-pointer appearance-none rounded-full bg-[var(--border-strong)] accent-[var(--accent-green)]"
        style={{ accentColor: "var(--accent-green)" }}
      />
      <span className="w-9 text-right text-[12px] tabular-nums text-muted">
        {value.toFixed(2)}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */

interface SettingRowProps {
  label: string;
  description?: string;
  disabled?: boolean;
  children: ReactNode;
}

export function SettingRow({
  label,
  description,
  disabled = false,
  children,
}: SettingRowProps) {
  return (
    <div
      aria-disabled={disabled || undefined}
      className={cx(
        "flex items-center justify-between gap-6 py-[11px]",
        disabled && "opacity-45",
      )}
    >
      <div className="min-w-0">
        <div className="text-[12.5px] text-ink">{label}</div>
        {description && (
          <div className="mt-0.5 text-[11.5px] leading-snug text-muted">
            {description}
          </div>
        )}
      </div>
      <div className="flex-none">{children}</div>
    </div>
  );
}

export function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-line px-7 py-5 last:border-b-0">
      <h3 className="mb-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted">
        {title}
      </h3>
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}
