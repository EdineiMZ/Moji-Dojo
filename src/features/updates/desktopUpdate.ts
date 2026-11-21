import { RELEASES_PAGE, type ReleaseInfo } from './release';

/** Uma atualização do app de Windows achada pelo atualizador do Tauri, pronta para ser instalada. */
export interface DesktopUpdateHandle {
  version: string;
  notes: string;
  /** Baixa, confere a assinatura e instala; `onProgress` recebe 0 a 1 (ou null se o tamanho for desconhecido). O app fecha e reabre sozinho. */
  install: (onProgress: (fraction: number | null) => void) => Promise<void>;
}

/** O atualizador do sistema (plugin updater do Tauri); null fora do app de Windows. */
export interface DesktopUpdater {
  check: () => Promise<DesktopUpdateHandle | null>;
}

export type DesktopCheckResult =
  | { status: 'newer'; release: ReleaseInfo; install: DesktopUpdateHandle['install'] }
  | { status: 'current' }
  /** Sem internet, sem release publicada ou erro do servidor: nunca trava o app. */
  | { status: 'error' };

/** Pergunta ao atualizador se há versão nova. Qualquer falha (offline, 404, assinatura) vira `error`, sem lançar. */
export async function checkDesktopUpdate(updater: DesktopUpdater): Promise<DesktopCheckResult> {
  try {
    const found = await updater.check();
    if (!found) return { status: 'current' };
    return {
      status: 'newer',
      release: { version: found.version, pageUrl: RELEASES_PAGE, apkUrl: null, notes: found.notes.trim().slice(0, 600) },
      install: found.install,
    };
  } catch {
    return { status: 'error' };
  }
}
