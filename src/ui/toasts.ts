/**
 * Plashki of the interface (docs/design/v2 §2, rule 5): a short line at the
 * bottom with "Отменить". The app's own notices are shown next to them.
 */
import { createSignal } from 'solid-js';

export interface ToastAction {
  label: string;
  run: () => void | Promise<void>;
}

export interface Toast {
  id: number;
  text: string;
  action?: ToastAction;
}

/** How long a plashka lives. */
export const TOAST_MS = 4000;

const [toasts, setToasts] = createSignal<Toast[]>([]);
let next = 1;

export { toasts };

export function pushToast(toast: Omit<Toast, 'id'>): number {
  const id = next++;
  // One action at a time: a new plashka replaces the older ones.
  setToasts([{ ...toast, id }]);
  return id;
}

export function dismissToast(id: number): void {
  setToasts((list) => list.filter((t) => t.id !== id));
}
