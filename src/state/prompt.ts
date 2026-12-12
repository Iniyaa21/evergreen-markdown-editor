import { create } from "zustand";

export type UnsavedChoice = "save" | "discard" | "cancel";

interface PromptStore {
  open: boolean;
  fileName: string;
  settling: boolean;
}

export const useUnsavedPromptStore = create<PromptStore>()(() => ({
  open: false,
  fileName: "",
  settling: false,
}));

let pendingResolve: ((choice: UnsavedChoice) => void) | null = null;

/**
 * Asked before discarding an unsaved document. Resolves with the user's
 * decision; the caller performs the save when needed.
 */
export function requestUnsavedChoice(fileName: string): Promise<UnsavedChoice> {
  pendingResolve?.("cancel");
  return new Promise((resolve) => {
    pendingResolve = resolve;
    useUnsavedPromptStore.setState({ open: true, fileName, settling: false });
  });
}

export function settleUnsavedChoice(choice: UnsavedChoice) {
  const resolve = pendingResolve;
  pendingResolve = null;
  useUnsavedPromptStore.setState({ open: false, settling: false });
  resolve?.(choice);
}

export function setPromptSettling(settling: boolean) {
  useUnsavedPromptStore.setState({ settling });
}

interface ConfirmStore {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  tone: "default" | "danger";
}

export const useConfirmStore = create<ConfirmStore>()(() => ({
  open: false,
  title: "",
  body: "",
  confirmLabel: "Continue",
  cancelLabel: "Cancel",
  tone: "default",
}));

let confirmResolve: ((confirmed: boolean) => void) | null = null;

export function requestConfirmation(options: {
  title: string;
  body: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
}): Promise<boolean> {
  confirmResolve?.(false);
  return new Promise((resolve) => {
    confirmResolve = resolve;
    useConfirmStore.setState({
      open: true,
      title: options.title,
      body: options.body,
      confirmLabel: options.confirmLabel ?? "Continue",
      cancelLabel: options.cancelLabel ?? "Cancel",
      tone: options.tone ?? "default",
    });
  });
}

export function settleConfirmation(confirmed: boolean) {
  const resolve = confirmResolve;
  confirmResolve = null;
  useConfirmStore.setState({ open: false });
  resolve?.(confirmed);
}
