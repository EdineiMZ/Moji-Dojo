import { isImmersiveRoute, SIDEBAR_MIN_WIDTH } from './desktop';
import { isActive, MAIN_NAV } from '@/components/desktop/navItems';

describe('layout de desktop', () => {
  it('telas de foco escondem a barra lateral; as demais não', () => {
    for (const path of ['/lesson/hira:L0', '/review', '/mixed', '/practice', '/placement', '/rescue', '/welcome']) {
      expect(isImmersiveRoute(path)).toBe(true);
    }
    for (const path of ['/', '/trail', '/listen', '/phrases', '/keyboard', '/settings', '/settings/ia', '/credits', '/mochi']) {
      expect(isImmersiveRoute(path)).toBe(false);
    }
  });

  it('não confunde rotas com o mesmo começo (/reviews não é /review)', () => {
    expect(isImmersiveRoute('/reviewing')).toBe(false);
  });

  it('a barra lateral só aparece a partir de uma largura confortável', () => {
    expect(SIDEBAR_MIN_WIDTH).toBeGreaterThanOrEqual(800);
  });
});

describe('itens da barra lateral', () => {
  it('Início só fica ativo na raiz; as outras também nas subtelas', () => {
    expect(isActive('/', '/')).toBe(true);
    expect(isActive('/', '/trail')).toBe(false);
    expect(isActive('/settings', '/settings/ia')).toBe(true);
    expect(isActive('/trail', '/trail')).toBe(true);
    expect(isActive('/trail', '/trailer')).toBe(false);
  });

  it('as cinco abas do celular estão na barra, com atalhos Ctrl+1 a Ctrl+5', () => {
    expect(MAIN_NAV.map((i) => i.href)).toEqual(['/', '/trail', '/listen', '/phrases', '/keyboard']);
    expect(MAIN_NAV.map((i) => i.shortcut)).toEqual(['Ctrl+1', 'Ctrl+2', 'Ctrl+3', 'Ctrl+4', 'Ctrl+5']);
  });
});
