import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isTauri } from "@/lib/tauri";
import { useDocumentStore, useIsDirty } from "@/state/document";

/** Keeps the native window title (Dock, Window menu, Mission Control) in sync. */
export function useWindowTitle() {
  const name = useDocumentStore((state) => state.name);
  const path = useDocumentStore((state) => state.path);
  const isDirty = useIsDirty();

  useEffect(() => {
    if (!isTauri()) return;
    const label = path ? name : "Untitled";
    const title = `${isDirty ? "• " : ""}${label} — Evergreen`;

    try {
      void getCurrentWindow().setTitle(title);
    } catch {
      /* ignore — the native window is unavailable */
    }
  }, [name, path, isDirty]);
}
