import { create } from 'zustand';
import { appInfo } from '@/platform/appInfo';
import { desktopUpdater } from '@/platform/updater';
import { useSettingsStore } from '@/store';
import { checkDesktopUpdate, type DesktopUpdateHandle } from './desktopUpdate';
import { checkForUpdate, type ReleaseInfo, type UpdateResult } from './release';
import { isCheckDue } from './settings';

/** Versão instalada, lida do app.json. */
export const installedVersion = (): string => appInfo.version();

interface UpdateState {
  /** Release mais nova que a instalada, se a última consulta achou uma. */
  release: ReleaseInfo | null;
  checking: boolean;
  /** Resultado da última consulta feita nesta abertura do app (null = ainda não consultou). */
  last: UpdateResult['status'] | null;
  /** Windows: a nova versão está sendo baixada e instalada. */
  installing: boolean;
  /** Windows: quanto já baixou (0 a 1); null se o tamanho é desconhecido. */
  progress: number | null;
  installError: string | null;
}

/** Estado da checagem nesta abertura do app (não é salvo: o que persiste fica nos Ajustes). */
export const useUpdateStore = create<UpdateState>(() => ({ release: null, checking: false, last: null, installing: false, progress: null, installError: null }));

/** Windows: como instalar a versão achada pela última consulta (fica aqui porque não é um dado que se salva). */
let pendingInstall: DesktopUpdateHandle['install'] | null = null;

/**
 * Consulta o GitHub. `force` ignora o intervalo de um dia e a opção "procurar sozinho" (botão "Procurar agora"); sem ele, só
 * consulta se estiver ligado e se faz mais de um dia da última vez. Falha de rede não registra a hora: tenta de novo na próxima abertura.
 */
export async function runUpdateCheck(force = false, now: number = Date.now()): Promise<UpdateResult['status'] | 'skipped'> {
  const settings = useSettingsStore.getState();
  if (!force && !isCheckDue(settings.updates, now)) return 'skipped';
  if (useUpdateStore.getState().checking) return 'skipped';
  useUpdateStore.setState({ checking: true });
  // No Windows quem atualiza é o atualizador do Tauri (o aviso de APK não serve para o PC); nunca trava se estiver offline.
  let result: UpdateResult;
  if (desktopUpdater) {
    const desktop = await checkDesktopUpdate(desktopUpdater);
    pendingInstall = desktop.status === 'newer' ? desktop.install : null;
    result = desktop.status === 'newer' ? { status: 'newer', release: desktop.release } : { status: desktop.status };
  } else {
    result = await checkForUpdate(installedVersion());
  }
  useUpdateStore.setState({ checking: false, last: result.status, release: result.status === 'newer' ? result.release : null });
  if (result.status !== 'error') settings.setUpdates({ lastCheckAt: now });
  return result.status;
}

/** Windows: baixa e instala a versão achada (só depois que a pessoa pede). O app fecha e abre de novo sozinho. */
export async function installDesktopUpdate(): Promise<void> {
  const install = pendingInstall;
  if (!install || useUpdateStore.getState().installing) return;
  useUpdateStore.setState({ installing: true, progress: null, installError: null });
  try {
    await install((progress) => useUpdateStore.setState({ progress }));
  } catch {
    useUpdateStore.setState({ installError: 'Não consegui instalar a atualização. Confira a internet e tente de novo.' });
  } finally {
    useUpdateStore.setState({ installing: false });
  }
}
