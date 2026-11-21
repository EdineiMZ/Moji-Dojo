import type { LinksAdapter } from './types';

/** Abre o endereço numa aba nova, sem dar à página aberta acesso à nossa (noopener). */
export const links: LinksAdapter = {
  openUrl: (url) => {
    window.open(url, '_blank', 'noopener,noreferrer');
    return Promise.resolve();
  },
};

/** Atalho usado pelas telas: abre o endereço e ignora falhas. */
export const openLink = (url: string): void => {
  links.openUrl(url).catch(() => undefined);
};
