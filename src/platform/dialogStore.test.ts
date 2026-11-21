import { useDialogStore } from './dialogStore';

const store = () => useDialogStore.getState();

beforeEach(() => {
  useDialogStore.setState({ queue: [] });
});

describe('fila de diálogos', () => {
  it('abre com os botões dados e chama o botão escolhido ao fechar', () => {
    const sair = jest.fn();
    const ficar = jest.fn();
    store().open('Sair?', 'Perde o teste.', [
      { text: 'Continuar', style: 'cancel', onPress: ficar },
      { text: 'Sair', style: 'destructive', onPress: sair },
    ]);
    expect(store().queue).toHaveLength(1);
    store().close(1);
    expect(sair).toHaveBeenCalledTimes(1);
    expect(ficar).not.toHaveBeenCalled();
    expect(store().queue).toHaveLength(0);
  });

  it('sem botões, mostra um OK', () => {
    store().open('Aviso', 'Texto');
    expect(store().queue[0]?.buttons.map((b) => b.text)).toEqual(['OK']);
  });

  it('Esc (fechar sem escolher) aciona o botão cancelar, se existir', () => {
    const ficar = jest.fn();
    const sair = jest.fn();
    store().open('Sair?', '', [
      { text: 'Sair', style: 'destructive', onPress: sair },
      { text: 'Continuar', style: 'cancel', onPress: ficar },
    ]);
    store().close(null);
    expect(ficar).toHaveBeenCalledTimes(1);
    expect(sair).not.toHaveBeenCalled();
  });

  it('vários diálogos viram uma fila, um de cada vez', () => {
    store().open('A', '');
    store().open('B', '');
    expect(store().queue[0]?.title).toBe('A');
    store().close(0);
    expect(store().queue[0]?.title).toBe('B');
    store().close(0);
    expect(store().queue).toHaveLength(0);
  });

  it('fechar sem nenhum diálogo aberto não faz nada', () => {
    expect(() => store().close(0)).not.toThrow();
  });
});
