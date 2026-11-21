import { Linking } from 'react-native';
import type { LinksAdapter } from './types';

/** Abre endereços no navegador do celular. */
export const links: LinksAdapter = {
  openUrl: (url) => Linking.openURL(url),
};

/** Atalho usado pelas telas: abre o endereço e ignora falhas (sem navegador, endereço inválido). */
export const openLink = (url: string): void => {
  links.openUrl(url).catch(() => undefined);
};
