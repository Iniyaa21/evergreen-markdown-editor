import type { ReactNode } from "react";
import { cx } from "@/lib/utils";

interface IconButtonProps {
  label: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  active?: boolean;
  shortcut?: string;
  className?: string;
}

export function IconButton({
  label,
  onClick,
  children,
  disabled,
  active,
  shortcut,
  className,
}: IconButtonProps) {
  return (
    <button
      type="button"
      className={cx("icon-button", className)}
      onClick={onClick}
      disabled={disabled}
      data-active={active ? "true" : undefined}
      aria-label={label}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut})` : label}
    >
      {children}
    </button>
  );
}
