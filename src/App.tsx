import { Toolbar } from "@/components/Toolbar";
import { SplitView } from "@/components/SplitView";
import { StatusBar } from "@/components/StatusBar";
import { SettingsDialog } from "@/components/SettingsDialog";
import { UnsavedDialog } from "@/components/UnsavedDialog";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Toast } from "@/components/Toast";
import { DropOverlay } from "@/components/DropOverlay";
import { useAppearance } from "@/theme/useAppearance";
import { useDesignTokens } from "@/theme/useDesignTokens";
import { useWindowTitle } from "@/hooks/useWindowTitle";
import { useAutoSave } from "@/hooks/useAutoSave";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useSessionPersistence } from "@/hooks/useSessionPersistence";
import { useNativeIntegration } from "@/hooks/useNativeIntegration";
import { useUiStore } from "@/state/ui";

export default function App() {
  const { theme, appearance, cycle } = useAppearance();
  useDesignTokens();
  useWindowTitle();
  useAutoSave();
  useKeyboardShortcuts();
  useSessionPersistence();
  const draggingFiles = useNativeIntegration();

  const settingsOpen = useUiStore((state) => state.settingsOpen);
  const setSettingsOpen = useUiStore((state) => state.setSettingsOpen);

  return (
    <div className="flex h-full flex-col overflow-hidden bg-main text-ink">
      <Toolbar
        theme={theme}
        appearance={appearance}
        onCycleTheme={cycle}
      />
      <main className="flex min-h-0 flex-1">
        <SplitView />
      </main>
      <StatusBar />
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <UnsavedDialog />
      <ConfirmDialog />
      <Toast />
      {draggingFiles && <DropOverlay />}
    </div>
  );
}
