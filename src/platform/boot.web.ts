import { appInfo } from './appInfo';
import { loadDesktopVersion } from './desktopVersion';
import { tauriStorageDeps } from './desktopTauri';
import { createDesktopStorage, setDesktopStorage } from './desktopStorage';
import { isDesktop } from './isDesktop';

/**
 * No app de Windows, carrega o progresso do arquivo para a memória antes do app abrir (o app lê o armazenamento de forma
 * síncrona). Se algo falhar, o app abre com o armazenamento do navegador em vez de não abrir.
 */
export async function bootPlatform(): Promise<void> {
  if (!isDesktop()) return;
  // A versão do instalador vem primeiro: o snapshot antes de migrar e o aviso de versão nova dependem dela.
  await loadDesktopVersion();
  try {
    const storage = await createDesktopStorage(tauriStorageDeps(appInfo.version()));
    setDesktopStorage(storage);
    // Ao esconder ou fechar a janela, grava o que estiver pendente.
    const flush = () => void storage.flush();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
    window.addEventListener('pagehide', flush);
  } catch (error) {
    console.error('[armazenamento] não consegui abrir o armazenamento do Windows', error);
  }
}
