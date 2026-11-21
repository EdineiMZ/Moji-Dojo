/** Destinos da barra lateral (as mesmas abas do dispositivo, mais Mochi e Ajustes). */
export interface NavItem {
  href: '/' | '/trail' | '/listen' | '/phrases' | '/keyboard' | '/mochi' | '/settings' | '/shortcuts';
  title: string;
  glyph: string;
  /** Atalho de teclado (Ctrl+número), mostrado ao lado. */
  shortcut?: string;
}

export const MAIN_NAV: readonly NavItem[] = [
  { href: '/', title: 'Início', glyph: '今', shortcut: 'Ctrl+1' },
  { href: '/trail', title: 'Trilha', glyph: '道', shortcut: 'Ctrl+2' },
  { href: '/listen', title: 'Ouvir', glyph: '聞', shortcut: 'Ctrl+3' },
  { href: '/phrases', title: 'Frases', glyph: '話', shortcut: 'Ctrl+4' },
  { href: '/keyboard', title: 'Teclado', glyph: 'あ', shortcut: 'Ctrl+5' },
];

export const EXTRA_NAV: readonly NavItem[] = [
  { href: '/mochi', title: 'Mochi', glyph: '猫' },
  { href: '/settings', title: 'Ajustes', glyph: '設', shortcut: 'Ctrl+,' },
  { href: '/shortcuts', title: 'Atalhos', glyph: '鍵', shortcut: 'F1' },
];

/** O destino está ativo para este caminho? A Início ('/') só vale para ela mesma. */
export const isActive = (href: NavItem['href'], pathname: string): boolean =>
  href === '/' ? pathname === '/' || pathname === '' : pathname === href || pathname.startsWith(`${href}/`);
