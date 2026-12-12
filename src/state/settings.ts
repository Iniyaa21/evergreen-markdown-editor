import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Appearance = "light" | "dark" | "system";
export type EditorFontId = "ibm-plex-mono" | "jetbrains-mono";
export type PreviewFontId = "lora" | "source-serif-4";

export interface Settings {
  appearance: Appearance;
  editorFont: EditorFontId;
  editorFontSize: number;
  previewFont: PreviewFontId;
  previewFontSize: number;
  lineHeight: number;
  wordWrap: boolean;
  lineNumbers: boolean;
  autoSave: boolean;
  autoSaveDelay: number;
  decorations: boolean;
  reducedMotion: boolean;
}

export const EDITOR_FONTS: { id: EditorFontId; label: string }[] = [
  { id: "ibm-plex-mono", label: "IBM Plex Mono" },
  { id: "jetbrains-mono", label: "JetBrains Mono" },
];

export const PREVIEW_FONTS: { id: PreviewFontId; label: string }[] = [
  { id: "lora", label: "Lora" },
  { id: "source-serif-4", label: "Source Serif 4" },
];

const EDITOR_FONT_STACKS: Record<EditorFontId, string> = {
  "ibm-plex-mono": "'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace",
  "jetbrains-mono": "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
};

const PREVIEW_FONT_STACKS: Record<PreviewFontId, string> = {
  lora: "'Lora', 'Iowan Old Style', Georgia, serif",
  "source-serif-4": "'Source Serif 4', 'Iowan Old Style', Georgia, serif",
};

export const FONT_SIZE_LIMITS = { min: 12, max: 34, step: 1 } as const;
export const LINE_HEIGHT_LIMITS = { min: 1.4, max: 2.2, step: 0.05 } as const;
export const PREVIEW_SIZE_LIMITS = { min: 13, max: 26, step: 1 } as const;
export const AUTO_SAVE_OPTIONS = [
  { value: 500, label: "0.5 seconds" },
  { value: 1000, label: "1 second" },
  { value: 2000, label: "2 seconds" },
  { value: 4000, label: "4 seconds" },
  { value: 8000, label: "8 seconds" },
];

export const DEFAULT_SETTINGS: Settings = {
  appearance: "system",
  editorFont: "ibm-plex-mono",
  editorFontSize: 15,
  previewFont: "lora",
  previewFontSize: 17,
  lineHeight: 1.75,
  wordWrap: true,
  lineNumbers: false,
  autoSave: false,
  autoSaveDelay: 2000,
  decorations: true,
  reducedMotion: false,
};

interface SettingsStore extends Settings {
  update: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  adjustEditorFontSize: (delta: number) => void;
  reset: () => void;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set, get) => ({
      ...DEFAULT_SETTINGS,
      update: (key, value) =>
        set({ [key]: value } as Pick<Settings, typeof key>),
      adjustEditorFontSize: (delta) =>
        set({
          editorFontSize: clamp(
            Math.round(get().editorFontSize + delta),
            FONT_SIZE_LIMITS.min,
            FONT_SIZE_LIMITS.max,
          ),
        }),
      reset: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: "evergreen:settings",
      version: 1,
      partialize: (state): Settings => ({
        appearance: state.appearance,
        editorFont: state.editorFont,
        editorFontSize: state.editorFontSize,
        previewFont: state.previewFont,
        previewFontSize: state.previewFontSize,
        lineHeight: state.lineHeight,
        wordWrap: state.wordWrap,
        lineNumbers: state.lineNumbers,
        autoSave: state.autoSave,
        autoSaveDelay: state.autoSaveDelay,
        decorations: state.decorations,
        reducedMotion: state.reducedMotion,
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<Settings>;
        return { ...current, ...saved };
      },
    },
  ),
);

export const editorFontStack = (id: EditorFontId) =>
  EDITOR_FONT_STACKS[id] ?? EDITOR_FONT_STACKS["ibm-plex-mono"];

export const previewFontStack = (id: PreviewFontId) =>
  PREVIEW_FONT_STACKS[id] ?? PREVIEW_FONT_STACKS.lora;
