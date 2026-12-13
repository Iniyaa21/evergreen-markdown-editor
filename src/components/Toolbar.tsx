import {
  ChevronDown,
  Columns2,
  FilePlus,
  FileText,
  FolderOpen,
  FolderSearch,
  Monitor,
  Moon,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Settings2,
  Sun,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Undo2,
} from "lucide-react";
import { redo, undo } from "@codemirror/commands";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { editorRegistry } from "@/editor/registry";
import { IconButton } from "@/components/ui/IconButton";
import {
  MenuItem,
  MenuLabel,
  MenuSeparator,
  Popover,
} from "@/components/ui/Popover";
import { Garland, EvergreenMark, HollySprig } from "@/components/decorations";
import {
  newDocument,
  openDocumentViaDialog,
  openRecentFile,
  saveCurrentDocument,
  saveDocumentAs,
} from "@/fs/documents";
import { cx, dirname, formatRelativeTime } from "@/lib/utils";
import { useIsDirty, useDocumentStore } from "@/state/document";
import { useRecentStore } from "@/state/recent";
import { useSettingsStore, type Appearance } from "@/state/settings";
import { useUiStore } from "@/state/ui";
import type { ResolvedTheme } from "@/theme/useAppearance";

const THEME_ICONS: Record<Appearance, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

const THEME_LABELS: Record<Appearance, string> = {
  light: "Light theme",
  dark: "Dark theme",
  system: "System theme",
};

interface ToolbarProps {
  theme: ResolvedTheme;
  appearance: Appearance;
  onCycleTheme: () => void;
}

export function Toolbar({ appearance, onCycleTheme }: ToolbarProps) {
  const name = useDocumentStore((state) => state.name);
  const path = useDocumentStore((state) => state.path);
  const isDirty = useIsDirty();
  const recentEntries = useRecentStore((state) => state.entries);
  const clearRecent = useRecentStore((state) => state.clear);
  const decorations = useSettingsStore((state) => state.decorations);
  const reducedMotion = useSettingsStore((state) => state.reducedMotion);
  const syncScroll = useUiStore((state) => state.syncScroll);
  const toggleSyncScroll = useUiStore((state) => state.toggleSyncScroll);
  const setSettingsOpen = useUiStore((state) => state.setSettingsOpen);

  const ThemeIcon = THEME_ICONS[appearance];

  const applyLayout = (editorVisible: boolean, previewVisible: boolean) =>
    useUiStore.setState({ editorVisible, previewVisible });

  return (
    <header className="relative z-30 flex-none bg-main">
      <div
        data-tauri-drag-region
        className="flex h-[46px] select-none items-center gap-2 pl-[84px] pr-2.5"
      >
        <div
          data-tauri-drag-region
          className="flex flex-none items-center gap-2 pr-1"
        >
          <EvergreenMark size={19} />
          <span
            data-tauri-drag-region
            className="text-[13px] font-semibold tracking-[0.01em] text-ink"
          >
            Evergreen
          </span>
          {decorations && (
            <HollySprig
              size={14}
              opacity={0.85}
              className="mt-0.5"
            />
          )}
        </div>

        <div
          data-tauri-drag-region
          className="flex min-w-0 flex-1 justify-center"
        >
          <Popover
            width={268}
            align="end"
            trigger={({ open, toggle }) => (
              <button
                type="button"
                onClick={toggle}
                title={path ?? "Untitled document"}
                className={cx(
                  "flex h-7 min-w-0 max-w-[360px] items-center gap-1.5 rounded-lg px-2.5 transition-colors",
                  open ? "bg-surface" : "hover:bg-surface",
                )}
              >
                <span className="truncate text-[12.5px] text-ink">
                  {path ? name : "Untitled"}
                </span>
                {isDirty && (
                  <span
                    className="h-[5px] w-[5px] flex-none rounded-full bg-accent"
                    title="Unsaved changes"
                  />
                )}
                <ChevronDown
                  size={12}
                  strokeWidth={2}
                  className={cx(
                    "flex-none text-muted transition-transform duration-150",
                    open && "rotate-180",
                  )}
                />
              </button>
            )}
          >
            {(close) => (
              <>
                <MenuItem
                  icon={<FilePlus size={14} />}
                  label="New Document"
                  hint="⌘N"
                  onClick={() => {
                    close();
                    void newDocument();
                  }}
                />
                <MenuItem
                  icon={<FolderOpen size={14} />}
                  label="Open…"
                  hint="⌘O"
                  onClick={() => {
                    close();
                    void openDocumentViaDialog();
                  }}
                />
                <MenuItem
                  icon={<Save size={14} />}
                  label="Save As…"
                  hint="⇧⌘S"
                  onClick={() => {
                    close();
                    void saveDocumentAs();
                  }}
                />
                <MenuSeparator />
                <MenuLabel>Recent documents</MenuLabel>
                {recentEntries.length === 0 ? (
                  <div className="px-2.5 pb-2 pt-1 text-[11.5px] text-muted">
                    Documents you open will appear here.
                  </div>
                ) : (
                  recentEntries.map((entry) => (
                    <button
                      key={entry.path}
                      type="button"
                      onClick={() => {
                        close();
                        void openRecentFile(entry.path);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-[5px] text-left transition-colors hover:bg-surface"
                    >
                      <FileText
                        size={13}
                        className="flex-none text-muted"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12.5px] text-ink">
                          {entry.name}
                        </span>
                        <span className="block truncate text-[10.5px] text-muted">
                          {dirname(entry.path)}
                        </span>
                      </span>
                      <span className="flex-none text-[10px] text-muted">
                        {formatRelativeTime(entry.openedAt)}
                      </span>
                    </button>
                  ))
                )}
                <MenuSeparator />
                <MenuItem
                  icon={<FolderSearch size={14} />}
                  label="Reveal in Finder"
                  disabled={!path}
                  onClick={() => {
                    close();
                    if (path) void revealItemInDir(path).catch(() => {});
                  }}
                />
                <MenuItem
                  icon={<Trash2 size={14} />}
                  label="Clear Recent Documents"
                  disabled={recentEntries.length === 0}
                  danger
                  onClick={() => clearRecent()}
                />
              </>
            )}
          </Popover>
        </div>

        <div
          data-tauri-drag-region
          className="flex flex-none items-center gap-0.5"
        >
          <IconButton
            label="Open file"
            shortcut="⌘O"
            onClick={() => void openDocumentViaDialog()}
          >
            <FolderOpen
              size={15}
              strokeWidth={1.7}
            />
          </IconButton>
          <IconButton
            label="Save"
            shortcut="⌘S"
            onClick={() => void saveCurrentDocument()}
          >
            <Save
              size={15}
              strokeWidth={1.7}
            />
          </IconButton>

          <div className="thin-divider mx-1.5" />

          <IconButton
            label="Undo"
            shortcut="⌘Z"
            onClick={() => {
              const view = editorRegistry.get();
              if (view) {
                undo(view);
                view.focus();
              }
            }}
          >
            <Undo2
              size={15}
              strokeWidth={1.7}
            />
          </IconButton>
          <IconButton
            label="Redo"
            shortcut="⇧⌘Z"
            onClick={() => {
              const view = editorRegistry.get();
              if (view) {
                redo(view);
                view.focus();
              }
            }}
          >
            <Redo2
              size={15}
              strokeWidth={1.7}
            />
          </IconButton>

          <div className="thin-divider mx-1.5" />

          <Popover
            width={214}
            trigger={({ open, toggle }) => (
              <IconButton
                label="Layout"
                onClick={toggle}
                active={open}
              >
                <Columns2
                  size={15}
                  strokeWidth={1.7}
                />
              </IconButton>
            )}
          >
            {(close) => (
              <>
                <MenuItem
                  icon={<Columns2 size={14} />}
                  label="Split view"
                  onClick={() => {
                    close();
                    applyLayout(true, true);
                  }}
                />
                <MenuItem
                  icon={<PanelLeft size={14} />}
                  label="Editor only"
                  onClick={() => {
                    close();
                    applyLayout(true, false);
                  }}
                />
                <MenuItem
                  icon={<PanelRight size={14} />}
                  label="Preview only"
                  onClick={() => {
                    close();
                    applyLayout(false, true);
                  }}
                />
                <MenuSeparator />
                <MenuItem
                  label="Reset split"
                  hint="50 / 50"
                  onClick={() => {
                    close();
                    useUiStore.getState().resetSplit();
                  }}
                />
              </>
            )}
          </Popover>

          <button
            type="button"
            onClick={toggleSyncScroll}
            aria-pressed={syncScroll}
            title={
              syncScroll
                ? "Disable sync scroll"
                : "Enable sync scroll between editor and preview"
            }
            className={cx(
              "flex h-7 flex-none items-center gap-1.5 whitespace-nowrap rounded-[7px] px-2 text-[12px] transition-colors duration-150",
              syncScroll
                ? "bg-[color-mix(in_srgb,var(--accent-green)_10%,transparent)] text-evergreen hover:bg-[color-mix(in_srgb,var(--accent-green)_16%,transparent)]"
                : "text-muted hover:bg-surface hover:text-ink",
            )}
          >
            {syncScroll ? (
              <ToggleRight
                size={15}
                strokeWidth={1.7}
              />
            ) : (
              <ToggleLeft
                size={15}
                strokeWidth={1.7}
              />
            )}
            <span>Sync scroll</span>
          </button>

          <IconButton
            label={THEME_LABELS[appearance]}
            shortcut="⌘⇧L"
            onClick={onCycleTheme}
          >
            <ThemeIcon
              size={15}
              strokeWidth={1.7}
            />
          </IconButton>

          <IconButton
            label="Settings"
            shortcut="⌘,"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings2
              size={15}
              strokeWidth={1.7}
            />
          </IconButton>
        </div>
      </div>

      {decorations && <Garland animate={!reducedMotion} />}
      <div className="h-px w-full bg-line" />
    </header>
  );
}
