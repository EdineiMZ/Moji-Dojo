/** Recursos do app de Windows que não existem no celular: bandeja do sistema e iniciar com o Windows. */
export interface DesktopApp {
  /** Estamos no app de Windows? No celular é falso e as outras funções não fazem nada. */
  available: boolean;
  /** Ao fechar a janela, o app fica na bandeja (e os lembretes continuam). Desligado: fechar sai do app. */
  setCloseToTray: (enabled: boolean) => Promise<void>;
  autostartEnabled: () => Promise<boolean>;
  setAutostart: (enabled: boolean) => Promise<void>;
}

/** Celular: nada disso existe. */
export const desktopApp: DesktopApp = {
  available: false,
  setCloseToTray: async () => undefined,
  autostartEnabled: async () => false,
  setAutostart: async () => undefined,
};
