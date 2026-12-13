import { useEffect } from "react";
import {
  ensureSessionRestored,
  flushSession,
  scheduleSessionSave,
  startSessionTracking,
} from "@/fs/session";
import { isTauri } from "@/lib/tauri";

/**
 * Restores the previous session on launch and keeps an up-to-date snapshot on
 * disk as the document and caret change. Restored unsaved edits stay marked as
 * unsaved — nothing is written back to the user's document.
 */
export function useSessionPersistence() {
  useEffect(() => {
    if (!isTauri()) return;

    let disposed = false;
    let stopTracking: (() => void) | null = null;

    void (async () => {
      await ensureSessionRestored();
      if (disposed) return;

      stopTracking = startSessionTracking();
      // Persist promptly so a crash immediately after launch still leaves a
      // valid snapshot behind.
      scheduleSessionSave();
    })();

    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") void flushSession();
    };
    const onPageHide = () => {
      void flushSession();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      disposed = true;
      stopTracking?.();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);
}
