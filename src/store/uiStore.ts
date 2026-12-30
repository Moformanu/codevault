import { create } from 'zustand';
import { uid } from '../lib/utils';

export type ToastVariant = 'success' | 'error' | 'info' | 'achievement' | 'xp';

export interface Toast {
  id: string;
  title: string;
  message?: string;
  variant: ToastVariant;
}

interface UIState {
  toasts: Toast[];
  pushToast: (toast: Omit<Toast, 'id'>, durationMs?: number) => string;
  dismissToast: (id: string) => void;
}

export const useUIStore = create<UIState>((set, get) => ({
  toasts: [],
  pushToast: (toast, durationMs = 4200) => {
    const id = uid('toast');
    set((state) => ({ toasts: [...state.toasts.slice(-3), { ...toast, id }] }));
    window.setTimeout(() => get().dismissToast(id), durationMs);
    return id;
  },
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}));
