import { useEffect } from "react";
import {
  editorFontStack,
  previewFontStack,
  useSettingsStore,
} from "@/state/settings";

/**
 * Pushes typography and motion preferences into CSS custom properties so the
 * editor, preview and chrome all react to settings without re-rendering the
 * CodeMirror instance.
 */
export function useDesignTokens() {
  const editorFont = useSettingsStore((state) => state.editorFont);
  const editorFontSize = useSettingsStore((state) => state.editorFontSize);
  const lineHeight = useSettingsStore((state) => state.lineHeight);
  const previewFont = useSettingsStore((state) => state.previewFont);
  const previewFontSize = useSettingsStore((state) => state.previewFontSize);
  const reducedMotion = useSettingsStore((state) => state.reducedMotion);

  useEffect(() => {
    const { style } = document.documentElement;
    style.setProperty("--font-editor", editorFontStack(editorFont));
    style.setProperty("--editor-font-size", `${editorFontSize}px`);
    style.setProperty("--editor-line-height", String(lineHeight));
    style.setProperty("--font-preview", previewFontStack(previewFont));
    style.setProperty("--preview-font-size", `${previewFontSize}px`);
  }, [editorFont, editorFontSize, lineHeight, previewFont, previewFontSize]);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = reducedMotion
      ? "true"
      : "false";
  }, [reducedMotion]);
}
