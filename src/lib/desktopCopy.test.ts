import { desktopCopy } from './desktopCopy';

describe('desktopCopy', () => {
  it('no celular o texto não muda', () => {
    expect(desktopCopy('Toque em “Verificar de novo”.', false)).toBe('Toque em “Verificar de novo”.');
  });

  it('as instruções falam de clique, não de toque', () => {
    expect(desktopCopy('Toque em “Verificar de novo”.', true)).toBe('Clique em “Verificar de novo”.');
    expect(desktopCopy('Depois de instalar, toque em Testar voz.', true)).toBe('Depois de instalar, clique em Testar voz.');
    expect(desktopCopy('Toque no botão para ouvir. Toque na carta.', true)).toBe('Clique no botão para ouvir. Clique na carta.');
    expect(desktopCopy('Toque, segure e deslize.', true)).toBe('Clique, segure e deslize.');
  });

  it('tocar vira clicar nas frases de instrução', () => {
    expect(desktopCopy('Ao tocar em uma letra, ela aparece.', true)).toBe('Ao clicar em uma letra, ela aparece.');
    expect(desktopCopy('Evite tocar no botão duas vezes.', true)).toBe('Evite clicar no botão duas vezes.');
  });

  it('o dedo vira o mouse', () => {
    expect(desktopCopy('Desenhe com o dedo.', true)).toBe('Desenhe com o mouse.');
    expect(desktopCopy('A direção do dedo escolhe a letra.', true)).toBe('A direção do mouse escolhe a letra.');
  });

  it('palavras do conteúdo de estudo e o verbo tocar sozinho ficam como estão', () => {
    expect(desktopCopy('A banda vai tocar uma música.', true)).toBe('A banda vai tocar uma música.');
    expect(desktopCopy('Ele tem um toque de celular novo.', true)).toBe('Ele tem um toque de celular novo.');
    expect(desktopCopy('Ouça a música tocando ao fundo.', true)).toBe('Ouça a música tocando ao fundo.');
  });

  it('texto sem nada a trocar volta igual', () => {
    expect(desktopCopy('Bem-vindo ao Moji Dojo!', true)).toBe('Bem-vindo ao Moji Dojo!');
  });
});
