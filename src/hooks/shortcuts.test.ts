import { dispatchKey, matchesShortcut, registerShortcuts, registeredCount, type KeyInfo, type Shortcut } from './shortcuts';

const key = (k: string, extra: Partial<KeyInfo> = {}): KeyInfo => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, inField: false, ...extra });
const sc = (over: Partial<Shortcut> & Pick<Shortcut, 'keys'>): Shortcut => ({ handler: jest.fn(), ...over });

describe('matchesShortcut', () => {
  it('compara a tecla sem diferenciar maiúscula', () => {
    expect(matchesShortcut(key('Enter'), sc({ keys: 'enter' }))).toBe(true);
    expect(matchesShortcut(key('z'), sc({ keys: 'Z' }))).toBe(true);
    expect(matchesShortcut(key('a'), sc({ keys: 'b' }))).toBe(false);
  });

  it('aceita uma lista de teclas', () => {
    const s = sc({ keys: ['arrowright', 'enter'] });
    expect(matchesShortcut(key('ArrowRight'), s)).toBe(true);
    expect(matchesShortcut(key('Enter'), s)).toBe(true);
    expect(matchesShortcut(key('x'), s)).toBe(false);
  });

  it('Ctrl precisa bater: Ctrl+Z não dispara o atalho do Z sozinho, e vice-versa (Cmd conta como Ctrl)', () => {
    const undo = sc({ keys: 'z', ctrl: true });
    expect(matchesShortcut(key('z', { ctrlKey: true }), undo)).toBe(true);
    expect(matchesShortcut(key('z', { metaKey: true }), undo)).toBe(true);
    expect(matchesShortcut(key('z'), undo)).toBe(false);
    expect(matchesShortcut(key('z', { ctrlKey: true }), sc({ keys: 'z' }))).toBe(false);
  });

  it('Alt precisa bater; Shift só importa se o atalho pedir', () => {
    expect(matchesShortcut(key('ArrowLeft', { altKey: true }), sc({ keys: 'arrowleft', alt: true }))).toBe(true);
    expect(matchesShortcut(key('ArrowLeft'), sc({ keys: 'arrowleft', alt: true }))).toBe(false);
    expect(matchesShortcut(key('?', { shiftKey: true }), sc({ keys: '?' }))).toBe(true);
    expect(matchesShortcut(key('?', { shiftKey: true }), sc({ keys: '?', shift: false }))).toBe(false);
  });

  it('em campo de texto os atalhos ficam quietos, salvo os que pedem allowInField', () => {
    expect(matchesShortcut(key('1', { inField: true }), sc({ keys: '1' }))).toBe(false);
    expect(matchesShortcut(key('1', { inField: true }), sc({ keys: '1', allowInField: true }))).toBe(true);
  });

  it('atalho desligado não dispara', () => {
    expect(matchesShortcut(key('1'), sc({ keys: '1', disabled: true }))).toBe(false);
  });
});

describe('registro de atalhos', () => {
  const cleanups: (() => void)[] = [];
  afterEach(() => {
    while (cleanups.length) cleanups.pop()?.();
  });

  it('executa o atalho encontrado e avisa que tratou', () => {
    const handler = jest.fn();
    cleanups.push(registerShortcuts(() => [sc({ keys: 'x', handler })]));
    expect(dispatchKey(key('x'))).toBe(true);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(dispatchKey(key('y'))).toBe(false);
  });

  it('o registro mais novo (tela da frente) vence o mais antigo para a mesma tecla', () => {
    const tras = jest.fn();
    const frente = jest.fn();
    cleanups.push(registerShortcuts(() => [sc({ keys: 'enter', handler: tras })]));
    cleanups.push(registerShortcuts(() => [sc({ keys: 'enter', handler: frente })]));
    dispatchKey(key('Enter'));
    expect(frente).toHaveBeenCalledTimes(1);
    expect(tras).not.toHaveBeenCalled();
  });

  it('se a tela da frente não trata a tecla, a de trás (ex.: navegação global) trata', () => {
    const global = jest.fn();
    cleanups.push(registerShortcuts(() => [sc({ keys: '1', ctrl: true, handler: global })]));
    cleanups.push(registerShortcuts(() => [sc({ keys: 'enter' })]));
    dispatchKey(key('1', { ctrlKey: true }));
    expect(global).toHaveBeenCalledTimes(1);
  });

  it('cancelar o registro tira o atalho (a tela saiu de foco)', () => {
    const handler = jest.fn();
    const before = registeredCount();
    const off = registerShortcuts(() => [sc({ keys: 'x', handler })]);
    expect(registeredCount()).toBe(before + 1);
    off();
    expect(registeredCount()).toBe(before);
    expect(dispatchKey(key('x'))).toBe(false);
  });

  it('lê os atalhos na hora, com o estado mais novo da tela', () => {
    let enabled = false;
    const handler = jest.fn();
    cleanups.push(registerShortcuts(() => [sc({ keys: 'x', handler, disabled: !enabled })]));
    expect(dispatchKey(key('x'))).toBe(false);
    enabled = true;
    expect(dispatchKey(key('x'))).toBe(true);
  });
});
