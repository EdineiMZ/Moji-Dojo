import { check } from '@tauri-apps/plugin-updater';
import type { DesktopUpdater } from '@/features/updates/desktopUpdate';
import { isDesktop } from './isDesktop';

/** Windows: o atualizador oficial do Tauri (GitHub Releases, instalador com assinatura conferida). */
export const desktopUpdater: DesktopUpdater | null = isDesktop()
  ? {
      check: async () => {
        const update = await check({ timeout: 8000 });
        if (!update) return null;
        return {
          version: update.version,
          notes: update.body ?? '',
          install: async (onProgress) => {
            let total = 0;
            let received = 0;
            await update.downloadAndInstall((event) => {
              if (event.event === 'Started') total = event.data.contentLength ?? 0;
              else if (event.event === 'Progress') {
                received += event.data.chunkLength;
                onProgress(total > 0 ? Math.min(received / total, 1) : null);
              } else if (event.event === 'Finished') onProgress(1);
            });
          },
        };
      },
    }
  : null;
