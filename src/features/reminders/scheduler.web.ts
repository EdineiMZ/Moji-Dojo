import { isPermissionGranted, requestPermission as askNotificationPermission, sendNotification } from '@tauri-apps/plugin-notification';
import { isDesktop } from '@/platform/isDesktop';
import { createDesktopScheduler, type PermissionState } from './desktopScheduler';
import type { PlannedReminder } from './plan';

export type { PermissionState };

/** Mesmo nome do canal do Android: no Windows não há canais, mas o resto do app usa a constante. */
export const CHANNEL_ID = 'lembretes';

const scheduler = createDesktopScheduler({
  notify: (title, body) => sendNotification({ title, body }),
  permission: async () => {
    if (!isDesktop()) return 'denied';
    return (await isPermissionGranted()) ? 'granted' : 'undetermined';
  },
  askPermission: async () => {
    if (!isDesktop()) return false;
    return (await askNotificationPermission()) === 'granted';
  },
  now: () => Date.now(),
  setTimer: (run, ms) => setTimeout(run, ms),
  clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
});

/** No Windows as notificações aparecem mesmo com o app aberto: nada a configurar. */
export function setupNotificationHandler(): void {}

export async function ensureChannel(): Promise<void> {}

export const permissionState = (): Promise<PermissionState> => scheduler.permission();

/** O Windows mostra as notificações do app sem pedir permissão; o plugin devolve o estado atual. */
export const requestPermission = async (): Promise<boolean> => (await scheduler.permission()) === 'granted' || scheduler.askPermission();

export const cancelAllReminders = (): Promise<void> => scheduler.cancelAll();

/** Troca tudo o que estava agendado pelo plano novo. Devolve quantos lembretes ficaram agendados. */
export const scheduleReminders = (plan: readonly PlannedReminder[]): Promise<number> => scheduler.schedule(plan);

/** Uma notificação de teste, em poucos segundos. */
export const sendTest = (): Promise<void> => scheduler.sendTest();
