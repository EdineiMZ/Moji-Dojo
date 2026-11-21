import { Platform, useWindowDimensions, type ViewStyle } from 'react-native';

/** Largura da janela a partir da qual aparece a barra lateral (abaixo, o app usa as abas do celular). */
export const SIDEBAR_MIN_WIDTH = 900;
/** Largura máxima confortável de leitura do conteúdo no computador. */
export const CONTENT_MAX_WIDTH = 880;
/** Largura máxima do conteúdo das telas em duas colunas (Início). */
export const CONTENT_MAX_WIDTH_WIDE = 1120;
/** Largura da janela (com a barra lateral) a partir da qual as telas largas usam duas colunas. */
export const COLUMNS_MIN_WIDTH = 1260;
/** Largura da barra lateral. */
export const SIDEBAR_WIDTH = 248;

/** O app está rodando no navegador/WebView (a versão de Windows)? No celular isto é sempre falso. */
export const isWebPlatform = Platform.OS === 'web';

/** Cursor de mãozinha nos itens clicáveis. No celular não existe: o objeto é vazio. */
export const pointer: ViewStyle = isWebPlatform ? ({ cursor: 'pointer' } as ViewStyle) : {};

/** Como o layout se organiza para a janela atual. Só no web há barra lateral e conteúdo centralizado. */
export function useDesktopLayout(): { desktop: boolean; sidebar: boolean; width: number } {
  const { width } = useWindowDimensions();
  return { desktop: isWebPlatform, sidebar: isWebPlatform && width >= SIDEBAR_MIN_WIDTH, width };
}

/** Telas de foco (lição, revisão, treino...): a barra lateral some para não distrair nem permitir sair sem a confirmação. */
const IMMERSIVE_PREFIXES = ['/lesson', '/review', '/mixed', '/practice', '/placement', '/rescue', '/welcome'] as const;

export const isImmersiveRoute = (pathname: string): boolean =>
  IMMERSIVE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
