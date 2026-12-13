import { useEffect } from "react";
import { Monitor, Moon, Sun, X } from "lucide-react";
import {
  Segmented,
  Select,
  SettingRow,
  SettingsSection,
  Slider,
  Stepper,
  Switch,
} from "@/components/ui/Controls";
import { IconButton } from "@/components/ui/IconButton";
import {
  AUTO_SAVE_OPTIONS,
  EDITOR_FONTS,
  FONT_SIZE_LIMITS,
  LINE_HEIGHT_LIMITS,
  PREVIEW_FONTS,
  PREVIEW_SIZE_LIMITS,
  useSettingsStore,
  type Appearance,
} from "@/state/settings";

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsDialog({ open, onClose }: SettingsDialogProps) {
  const settings = useSettingsStore();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center px-6"
      style={{
        backgroundColor: "color-mix(in srgb, #10130f 34%, transparent)",
      }}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="flex max-h-[86vh] w-full max-w-[620px] animate-rise-in flex-col overflow-hidden rounded-2xl border border-line bg-main shadow-[var(--shadow-pop)]"
      >
        <div className="flex flex-none items-center justify-between border-b border-line px-6 py-3.5">
          <h2 className="text-[13.5px] font-semibold tracking-[0.01em] text-ink">
            Settings
          </h2>
          <IconButton
            label="Close settings"
            onClick={onClose}
          >
            <X
              size={15}
              strokeWidth={1.8}
            />
          </IconButton>
        </div>

        {/* Reserve the scrollbar gutter permanently. With `overflow-y-auto`
         * the scrollbar is only laid out once it mounts, which narrows the
         * content box by its width and shifts every row. `overflow-y-scroll`
         * keeps the content width — and therefore each row's position — fixed,
         * while the styled transparent track stays invisible until needed. */}
        <div className="min-h-0 flex-1 overflow-y-scroll">
          <SettingsSection title="Appearance">
            <SettingRow
              label="Theme"
              description="Follow macOS or pick a theme."
            >
              <Segmented<Appearance>
                label="Theme"
                value={settings.appearance}
                onChange={(value) => settings.update("appearance", value)}
                options={[
                  {
                    value: "light",
                    label: "Light",
                    icon: (
                      <Sun
                        size={12}
                        strokeWidth={1.8}
                      />
                    ),
                  },
                  {
                    value: "dark",
                    label: "Dark",
                    icon: (
                      <Moon
                        size={12}
                        strokeWidth={1.8}
                      />
                    ),
                  },
                  {
                    value: "system",
                    label: "System",
                    icon: (
                      <Monitor
                        size={12}
                        strokeWidth={1.8}
                      />
                    ),
                  },
                ]}
              />
            </SettingRow>
          </SettingsSection>

          <SettingsSection title="Typography">
            <SettingRow label="Editor font">
              <Select
                label="Editor font"
                value={settings.editorFont}
                onChange={(value) => settings.update("editorFont", value)}
                options={EDITOR_FONTS.map((font) => ({
                  value: font.id,
                  label: font.label,
                }))}
              />
            </SettingRow>
            <SettingRow label="Editor size">
              <Stepper
                label="editor font size"
                value={settings.editorFontSize}
                min={FONT_SIZE_LIMITS.min}
                max={FONT_SIZE_LIMITS.max}
                onChange={(value) => settings.update("editorFontSize", value)}
              />
            </SettingRow>
            <SettingRow label="Preview font">
              <Select
                label="Preview font"
                value={settings.previewFont}
                onChange={(value) => settings.update("previewFont", value)}
                options={PREVIEW_FONTS.map((font) => ({
                  value: font.id,
                  label: font.label,
                }))}
              />
            </SettingRow>
            <SettingRow label="Preview size">
              <Stepper
                label="preview font size"
                value={settings.previewFontSize}
                min={PREVIEW_SIZE_LIMITS.min}
                max={PREVIEW_SIZE_LIMITS.max}
                onChange={(value) => settings.update("previewFontSize", value)}
              />
            </SettingRow>
            <SettingRow
              label="Line height"
              description="Spacing between editor lines."
            >
              <Slider
                label="Line height"
                value={settings.lineHeight}
                min={LINE_HEIGHT_LIMITS.min}
                max={LINE_HEIGHT_LIMITS.max}
                step={LINE_HEIGHT_LIMITS.step}
                onChange={(value) => settings.update("lineHeight", value)}
              />
            </SettingRow>
          </SettingsSection>

          <SettingsSection title="Editor">
            <SettingRow
              label="Word wrap"
              description="Wrap long lines to the pane width."
            >
              <Switch
                label="Word wrap"
                checked={settings.wordWrap}
                onChange={(value) => settings.update("wordWrap", value)}
              />
            </SettingRow>
            <SettingRow
              label="Line numbers"
              description="Show a quiet line number gutter."
            >
              <Switch
                label="Line numbers"
                checked={settings.lineNumbers}
                onChange={(value) => settings.update("lineNumbers", value)}
              />
            </SettingRow>
          </SettingsSection>

          <SettingsSection title="Files">
            <SettingRow
              label="Auto-save"
              description="Save your document quietly while you write."
            >
              <Switch
                label="Auto-save"
                checked={settings.autoSave}
                onChange={(value) => settings.update("autoSave", value)}
              />
            </SettingRow>
            <SettingRow
              label="Auto-save delay"
              description="How long to wait after you stop typing."
              disabled={!settings.autoSave}
            >
              <Select
                label="Auto-save delay"
                value={settings.autoSaveDelay}
                onChange={(value) => settings.update("autoSaveDelay", value)}
                options={AUTO_SAVE_OPTIONS}
                width={132}
                disabled={!settings.autoSave}
              />
            </SettingRow>
          </SettingsSection>

          <SettingsSection title="Decoration & motion">
            <SettingRow
              label="Festive details"
              description="Garland, holly and snowflake motifs."
            >
              <Switch
                label="Festive details"
                checked={settings.decorations}
                onChange={(value) => settings.update("decorations", value)}
              />
            </SettingRow>
            <SettingRow
              label="Reduced motion"
              description="Disable twinkling garland lights and animations."
            >
              <Switch
                label="Reduced motion"
                checked={settings.reducedMotion}
                onChange={(value) => settings.update("reducedMotion", value)}
              />
            </SettingRow>
          </SettingsSection>
        </div>

        <div className="flex flex-none items-center justify-between border-t border-line px-6 py-3">
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => settings.reset()}
          >
            Restore defaults
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onClose}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
