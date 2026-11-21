import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { kvStorage } from './storage';

export interface DesktopPrefsState {
  /** Ao fechar a janela, o app fica na bandeja do Windows. Desligado por padrão. */
  closeToTray: boolean;
  setCloseToTray: (value: boolean) => void;
}

/**
 * Preferências que só existem no app de Windows. Ficam fora das preferências gerais (e do backup de configurações), porque
 * dizem respeito a este computador. "Iniciar com o Windows" não fica aqui: o estado verdadeiro é o do próprio Windows.
 */
export const useDesktopPrefs = create<DesktopPrefsState>()(
  persist(
    (set) => ({
      closeToTray: false,
      setCloseToTray: (value) => set({ closeToTray: value === true }),
    }),
    {
      name: 'moji-dojo-desktop',
      version: 1,
      storage: createJSONStorage(() => kvStorage),
      partialize: ({ closeToTray }) => ({ closeToTray }),
      merge: (persisted, current) => ({ ...current, closeToTray: (persisted as Partial<DesktopPrefsState> | undefined)?.closeToTray === true }),
    },
  ),
);
