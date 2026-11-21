import { openUrl } from '@tauri-apps/plugin-opener';
import { isDesktop } from './isDesktop';
import type { LinksAdapter } from './types';

/**
 * No app de Windows abre pelo sistema (navegador padrão; também as páginas ms-settings: das Configurações). No navegador comum,
 * abre numa aba nova, sem dar à página aberta acesso à nossa (noopener).
 */
export const links: LinksAdapter = {
  openUrl: async (url) => {
    if (isDesktop()) {
      await openUrl(url);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  },
};

/** Atalho usado pelas telas: abre o endereço e ignora falhas. */
export const openLink = (url: string): void => {
  links.openUrl(url).catch(() => undefined);
};
