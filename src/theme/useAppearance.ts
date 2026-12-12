import { useCallback, useEffect, useState } from "react";
import { useSettingsStore, type Appearance } from "@/state/settings";

export type ResolvedTheme = "light" | "dark";

const SYSTEM_QUERY = "(prefers-color-scheme: dark)";

const readSystemTheme = (): ResolvedTheme =>
  typeof window !== "undefined" && window.matchMedia(SYSTEM_QUERY).matches
    ? "dark"
    : "light";

const APPEARANCE_ORDER: Appearance[] = ["light", "dark", "system"];

export const APPEARANCE_LABELS: Record<Appearance, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

/** Resolves the active theme, applies it to the document, and offers cycling. */
export function useAppearance() {
  const appearance = useSettingsStore((state) => state.appearance);
  const update = useSettingsStore((state) => state.update);
  const [systemTheme, setSystemTheme] =
    useState<ResolvedTheme>(readSystemTheme);

  useEffect(() => {
    const query = window.matchMedia(SYSTEM_QUERY);
    const listener = (event: MediaQueryListEvent) =>
      setSystemTheme(event.matches ? "dark" : "light");
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, []);

  const theme: ResolvedTheme =
    appearance === "system" ? systemTheme : appearance;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const cycle = useCallback(() => {
    const index = APPEARANCE_ORDER.indexOf(appearance);
    update(
      "appearance",
      APPEARANCE_ORDER[(index + 1) % APPEARANCE_ORDER.length] ?? "system",
    );
  }, [appearance, update]);

  return { theme, appearance, cycle };
}
