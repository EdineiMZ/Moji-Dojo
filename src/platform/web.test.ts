import { createWebFiles } from './files.web';
import { createWebStorage, type WebBackend } from './storage.web';

const fakeBackend = (): WebBackend & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
};

const brokenBackend: WebBackend = {
  getItem: () => {
    throw new Error('bloqueado');
  },
  setItem: () => {
    throw new Error('cota cheia');
  },
  removeItem: () => {
    throw new Error('bloqueado');
  },
};

describe('armazenamento web', () => {
  it('grava e lê pelo backend, e o dado sobrevive a uma instância nova', () => {
    const backend = fakeBackend();
    createWebStorage(backend).setItem('k', 'v');
    expect(backend.data.get('k')).toBe('v');
    expect(createWebStorage(backend).getItem('k')).toBe('v');
  });

  it('apaga no backend e na memória', () => {
    const backend = fakeBackend();
    const storage = createWebStorage(backend);
    storage.setItem('k', 'v');
    storage.removeItem('k');
    expect(storage.getItem('k')).toBeNull();
    expect(backend.data.has('k')).toBe(false);
  });

  it('sem localStorage ou com ele quebrado, o app segue na memória', () => {
    for (const backend of [null, brokenBackend]) {
      const storage = createWebStorage(backend);
      expect(storage.getItem('k')).toBeNull();
      storage.setItem('k', 'v');
      expect(storage.getItem('k')).toBe('v');
      storage.removeItem('k');
      expect(storage.getItem('k')).toBeNull();
    }
  });
});

describe('arquivos web', () => {
  it('salvar vira download', async () => {
    const download = jest.fn();
    const files = createWebFiles({ download });
    await expect(files.saveTextFile({ name: 'a.txt', text: 'oi', mimeType: 'text/plain', title: 't' })).resolves.toBe('saved');
    expect(download).toHaveBeenCalledWith('a.txt', 'oi', 'text/plain');
  });

  it('se o download falhar, copia o texto e avisa', async () => {
    const copy = jest.fn(async () => undefined);
    const files = createWebFiles({
      download: () => {
        throw new Error('bloqueado');
      },
      copy,
    });
    await expect(files.saveTextFile({ name: 'a.txt', text: 'oi', mimeType: 'text/plain', title: 't' })).resolves.toBe('text-after-error');
    expect(copy).toHaveBeenCalledWith('oi');
  });

  it('compartilhar usa a folha do navegador; se ela falhar, copia', async () => {
    const share = jest.fn(async () => undefined);
    const copy = jest.fn(async () => undefined);
    await createWebFiles({ download: jest.fn(), share, copy }).shareText('msg');
    expect(share).toHaveBeenCalledWith('msg');
    expect(copy).not.toHaveBeenCalled();

    const failing = jest.fn(async () => {
      throw new Error('cancelou');
    });
    await createWebFiles({ download: jest.fn(), share: failing, copy }).shareText('msg2');
    expect(copy).toHaveBeenCalledWith('msg2');
  });

  it('sem folha nem área de transferência, não lança erro', async () => {
    await expect(createWebFiles({ download: jest.fn() }).shareText('x')).resolves.toBeUndefined();
  });
});
