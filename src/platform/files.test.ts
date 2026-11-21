import { createMobileFiles, type FilesDeps } from './files';

const request = { name: 'a.txt', text: 'conteúdo', mimeType: 'text/plain', title: 'Enviar' };

function deps(over: Partial<FilesDeps> = {}): FilesDeps {
  return {
    writeTemp: jest.fn(() => 'file:///cache/a.txt'),
    sharingAvailable: jest.fn(async () => true),
    shareFile: jest.fn(async () => undefined),
    shareMessage: jest.fn(async () => undefined),
    ...over,
  };
}

describe('arquivos no celular', () => {
  it('grava no cache e compartilha o arquivo', async () => {
    const d = deps();
    await expect(createMobileFiles(d).saveTextFile(request)).resolves.toBe('file');
    expect(d.writeTemp).toHaveBeenCalledWith('a.txt', 'conteúdo');
    expect(d.shareFile).toHaveBeenCalledWith('file:///cache/a.txt', 'text/plain', 'Enviar');
    expect(d.shareMessage).not.toHaveBeenCalled();
  });

  it('sem compartilhamento de arquivo, envia o texto', async () => {
    const d = deps({ sharingAvailable: jest.fn(async () => false) });
    await expect(createMobileFiles(d).saveTextFile(request)).resolves.toBe('text');
    expect(d.shareMessage).toHaveBeenCalledWith('conteúdo');
    expect(d.shareFile).not.toHaveBeenCalled();
  });

  it('se gravar ou compartilhar falhar, envia o texto e avisa', async () => {
    const d = deps({ writeTemp: jest.fn(() => { throw new Error('disco cheio'); }) });
    await expect(createMobileFiles(d).saveTextFile(request)).resolves.toBe('text-after-error');
    expect(d.shareMessage).toHaveBeenCalledWith('conteúdo');
  });

  it('falha também no plano B não derruba o app', async () => {
    const d = deps({ shareFile: jest.fn(async () => { throw new Error('x'); }), shareMessage: jest.fn(async () => { throw new Error('y'); }) });
    await expect(createMobileFiles(d).saveTextFile(request)).resolves.toBe('text-after-error');
  });

  it('shareText repassa a mensagem; o celular não tem seletor de arquivo', async () => {
    const d = deps();
    const adapter = createMobileFiles(d);
    await adapter.shareText('oi');
    expect(d.shareMessage).toHaveBeenCalledWith('oi');
    expect(adapter.pickTextFile).toBeUndefined();
  });
});
