import { create } from 'zustand';

export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface DialogRequest {
  id: number;
  title: string;
  message: string;
  buttons: readonly DialogButton[];
}

interface DialogState {
  queue: readonly DialogRequest[];
  open: (title: string, message: string, buttons?: readonly DialogButton[]) => void;
  /** Fecha o diálogo da frente e chama o botão escolhido (índice) depois. */
  close: (buttonIndex: number | null) => void;
}

let nextId = 1;

/** Fila de diálogos do app (usada no computador, onde o Alert do React Native não faz nada). */
export const useDialogStore = create<DialogState>((set, get) => ({
  queue: [],
  open: (title, message, buttons) => {
    const list = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
    set((s) => ({ queue: [...s.queue, { id: nextId++, title, message, buttons: list }] }));
  },
  close: (buttonIndex) => {
    const [front, ...rest] = get().queue;
    if (!front) return;
    set({ queue: rest });
    if (buttonIndex === null) {
      // Esc ou toque fora: equivale ao botão "cancelar", se houver; senão só fecha.
      front.buttons.find((b) => b.style === 'cancel')?.onPress?.();
      return;
    }
    front.buttons[buttonIndex]?.onPress?.();
  },
}));
