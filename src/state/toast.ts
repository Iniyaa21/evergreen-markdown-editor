import { create } from "zustand";

export type ToastTone = "default" | "error" | "success";

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
  visible: boolean;
  show: (message: string, tone?: ToastTone) => void;
  dismiss: () => void;
}

let timer: ReturnType<typeof setTimeout> | null = null;

export const useToastStore = create<ToastState>()((set) => ({
  id: 0,
  message: "",
  tone: "default",
  visible: false,
  show: (message, tone = "default") => {
    if (timer) clearTimeout(timer);
    set((state) => ({ id: state.id + 1, message, tone, visible: true }));
    timer = setTimeout(
      () => {
        set({ visible: false });
        timer = null;
      },
      tone === "error" ? 6000 : 3200,
    );
  },
  dismiss: () => {
    if (timer) clearTimeout(timer);
    timer = null;
    set({ visible: false });
  },
}));

export const toast = (message: string, tone?: ToastTone) =>
  useToastStore.getState().show(message, tone);
