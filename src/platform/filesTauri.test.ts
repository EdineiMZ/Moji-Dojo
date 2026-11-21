import { createTauriFiles, type TauriFilesDeps } from './filesTauri';

const req = { name: 'a.mojidojo', text: 'MDJ1:abc', mimeType: 'text/plain', title: 'Backup', extensions: ['mojidojo'] };

function deps(over: Partial<TauriFilesDeps> = {}): TauriFilesDeps {
  return {
    pickSavePath: jest.fn(async () => 'C:/Users/x/a.mojidojo'),
    pickOpenPath: jest.fn(async () => 'C:/Users/x/b.mojidojo'),
    writeText: jest.fn(async () => undefined),
    readText: jest.fn(async () => 'MDJ1:conteudo'),
    copy: jest.fn(async () => undefined),
    ...over,
  };
}

describe('arquivos no Windows', () => {
  it('salvar: abre a janela com o nome e a extensão, grava no caminho escolhido', async () => {
    const d = deps();
    await expect(createTauriFiles(d).saveTextFile(req)).resolves.toBe('saved');
    expect(d.pickSavePath).toHaveBeenCalledWith('a.mojidojo', 'Backup', ['mojidojo']);
    expect(d.writeText).toHaveBeenCalledWith('C:/Users/x/a.mojidojo', 'MDJ1:abc');
  });

  it('cancelar a janela não grava nada', async () => {
    const d = deps({ pickSavePath: jest.fn(async () => null) });
    await expect(createTauriFiles(d).saveTextFile(req)).resolves.toBe('cancelled');
    expect(d.writeText).not.toHaveBeenCalled();
  });

  it('pasta sem permissão: copia o conteúdo e avisa', async () => {
    const d = deps({ writeText: jest.fn(async () => { throw new Error('acesso negado'); }) });
    await expect(createTauriFiles(d).saveTextFile(req)).resolves.toBe('text-after-error');
    expect(d.copy).toHaveBeenCalledWith('MDJ1:abc');
  });

  it('abrir: devolve o texto do arquivo escolhido; cancelar devolve null', async () => {
    const d = deps();
    await expect(createTauriFiles(d).pickTextFile?.(['mojidojo'])).resolves.toBe('MDJ1:conteudo');
    expect(d.readText).toHaveBeenCalledWith('C:/Users/x/b.mojidojo');
    const cancelled = deps({ pickOpenPath: jest.fn(async () => null) });
    await expect(createTauriFiles(cancelled).pickTextFile?.(['mojidojo'])).resolves.toBeNull();
    expect(cancelled.readText).not.toHaveBeenCalled();
  });

  it('compartilhar copia o texto', async () => {
    const d = deps();
    await createTauriFiles(d).shareText('oi');
    expect(d.copy).toHaveBeenCalledWith('oi');
  });
});
