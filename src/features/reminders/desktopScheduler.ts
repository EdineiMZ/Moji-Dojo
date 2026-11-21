import type { PlannedReminder } from './plan';

export type PermissionState = 'granted' | 'denied' | 'undetermined';

/** O que o agendador de desktop precisa do sistema: separado para ser testado com mocks. */
export interface DesktopSchedulerDeps {
  /** Mostra a notificação do Windows. */
  notify: (title: string, body: string) => Promise<void> | void;
  permission: () => Promise<PermissionState>;
  askPermission: () => Promise<boolean>;
  now: () => number;
  setTimer: (run: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
}

/** Limite de agendamentos de uma vez (o plano já é bem menor que isso). */
export const MAX_SCHEDULED = 40;
/** O setTimeout do navegador não passa de uns 24 dias (2^31 ms): lembretes mais distantes que isso ficam para a próxima sincronização. */
export const MAX_DELAY_MS = 2_000_000_000;

/**
 * Lembretes no Windows. A notificação nativa só sai com o app rodando (o Windows não agenda notificações de um app fechado), então
 * cada lembrete do plano vira um temporizador. Para os lembretes chegarem com a janela fechada, o app oferece "iniciar com o
 * Windows" e "minimizar para a bandeja ao fechar" (opt-in, nos Ajustes).
 */
export function createDesktopScheduler(deps: DesktopSchedulerDeps) {
  let timers: unknown[] = [];

  const cancelAll = async (): Promise<void> => {
    for (const timer of timers) deps.clearTimer(timer);
    timers = [];
  };

  const schedule = async (plan: readonly PlannedReminder[]): Promise<number> => {
    await cancelAll();
    const now = deps.now();
    let scheduled = 0;
    for (const reminder of plan.slice(0, MAX_SCHEDULED)) {
      const delay = reminder.at.getTime() - now;
      if (delay <= 0 || delay > MAX_DELAY_MS) continue;
      timers.push(
        deps.setTimer(() => {
          void Promise.resolve(deps.notify(reminder.title, reminder.body)).catch(() => undefined);
        }, delay),
      );
      scheduled += 1;
    }
    return scheduled;
  };

  const sendTest = async (): Promise<void> => {
    timers.push(
      deps.setTimer(() => {
        void Promise.resolve(deps.notify('Mochi chamando 🌸', 'Está funcionando! É assim que os lembretes vão aparecer.')).catch(() => undefined);
      }, 3000),
    );
  };

  return { cancelAll, schedule, sendTest, pending: () => timers.length, permission: deps.permission, askPermission: deps.askPermission };
}
