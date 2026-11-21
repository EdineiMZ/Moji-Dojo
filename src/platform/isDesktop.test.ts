import { isDesktop } from './isDesktop';

const g = globalThis as Record<string, unknown>;

afterEach(() => {
  delete g.__TAURI_INTERNALS__;
});

describe('isDesktop', () => {
  it('é falso no celular e no navegador comum (sem a marca do Tauri)', () => {
    expect(isDesktop()).toBe(false);
  });

  it('é verdadeiro quando a janela do Tauri injetou __TAURI_INTERNALS__', () => {
    g.__TAURI_INTERNALS__ = {};
    expect(isDesktop()).toBe(true);
  });
});
