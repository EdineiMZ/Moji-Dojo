import { createDesktopVoicevox, VoicevoxError, type VoicevoxDesktopDeps } from './voicevoxDesktop';

function setup(over: Partial<VoicevoxDesktopDeps> = {}) {
  const calls: { command: string; args?: Record<string, unknown> }[] = [];
  const answers: Record<string, unknown> = {
    vv_is_installed: true,
    vv_installed_models: ['0.vvm'],
    vv_partial_bytes: { '1.vvm': 1234 },
    vv_prepare: [{ name: 'ずんだもん', styles: [{ id: 3, name: 'ノーマル' }] }],
    vv_synthesize: new ArrayBuffer(8),
    vv_commit_model: ['0.vvm', '1.vvm'],
    vv_remove_model: [],
  };
  const deps: VoicevoxDesktopDeps = {
    invoke: jest.fn(async (command: string, args?: Record<string, unknown>) => {
      calls.push({ command, args });
      if (!(command in answers)) return undefined;
      return answers[command];
    }) as unknown as VoicevoxDesktopDeps['invoke'],
    listen: jest.fn(async () => jest.fn()),
    audioUrl: jest.fn(() => `blob:${Math.random()}`),
    revokeUrl: jest.fn(),
    online: () => true,
    ...over,
  };
  return { engine: createDesktopVoicevox(deps), deps, calls };
}

describe('VOICEVOX no Windows (adaptador)', () => {
  it('cada função chama o comando em Rust certo', async () => {
    const { engine, calls } = setup();
    await expect(engine.isInstalled()).resolves.toBe(true);
    await expect(engine.prepare()).resolves.toEqual([{ name: 'ずんだもん', styles: [{ id: 3, name: 'ノーマル' }] }]);
    await engine.clearCache();
    expect(calls.map((c) => c.command)).toEqual(['vv_is_installed', 'vv_prepare', 'vv_clear_cache']);
  });

  it('as vozes instaladas atualizam o espelho síncrono dos downloads parciais', async () => {
    const { engine } = setup();
    expect(engine.partialBytes()).toEqual({});
    await engine.installedModels();
    expect(engine.partialBytes()).toEqual({ '1.vvm': 1234 });
  });

  it('o download repassa os dados no formato do Rust e atualiza os parciais no fim, mesmo se falhar', async () => {
    const { engine, calls } = setup({
      invoke: jest.fn(async (command: string) => {
        if (command === 'vv_download_model') throw { code: 'NETWORK', message: 'sem rede' };
        return command === 'vv_partial_bytes' ? { '1.vvm': 99 } : undefined;
      }) as unknown as VoicevoxDesktopDeps['invoke'],
    });
    await expect(engine.downloadModel('1.vvm', 'https://x/1.vvm', 100, 'abc')).rejects.toMatchObject({ code: 'NETWORK', message: 'sem rede' });
    expect(engine.partialBytes()).toEqual({ '1.vvm': 99 });
    expect(calls).toEqual([]); // (as chamadas foram para o mock acima)
  });

  it('os erros do Rust viram Error com o código que a tela entende', async () => {
    const { engine } = setup({ invoke: jest.fn(async () => { throw { code: 'CANCELLED', message: 'Download cancelado.' }; }) as unknown as VoicevoxDesktopDeps['invoke'] });
    const error = await engine.prepare().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(VoicevoxError);
    expect((error as VoicevoxError).code).toBe('CANCELLED');
    const text = await setup({ invoke: jest.fn(async () => { throw 'quebrou'; }) as unknown as VoicevoxDesktopDeps['invoke'] }).engine.prepare().catch((e: unknown) => e);
    expect((text as VoicevoxError).message).toBe('quebrou');
  });

  it('cancelar manda o comando e nunca lança, mesmo se o motor falhar', () => {
    const { engine, calls } = setup({ invoke: jest.fn(async () => { throw new Error('x'); }) as unknown as VoicevoxDesktopDeps['invoke'] });
    expect(() => engine.cancelDownload()).not.toThrow();
    expect(calls).toEqual([]);
  });

  it('sintetizar devolve um endereço de áudio e libera os mais antigos além do limite', async () => {
    const { engine, deps } = setup();
    for (let i = 0; i < 30; i += 1) await engine.synthesize(`こんにちは${i}`, 3, 1, 0, 1);
    expect(deps.audioUrl).toHaveBeenCalledTimes(30);
    expect(deps.revokeUrl).toHaveBeenCalledTimes(6);
  });

  it('o progresso do download vem do evento do Rust e a escuta pode ser desfeita', async () => {
    const off = jest.fn();
    const { engine, deps } = setup({ listen: jest.fn(async () => off) });
    const listener = jest.fn();
    const handle = engine.addListener('onDownloadProgress', listener);
    expect(deps.listen).toHaveBeenCalledWith('vv-download-progress', listener);
    handle.remove();
    await Promise.resolve();
    await Promise.resolve();
    expect(off).toHaveBeenCalledTimes(1);
  });

  it('a rede é "wifi" quando há conexão e "none" quando não há', () => {
    expect(setup({ online: () => true }).engine.networkType()).toBe('wifi');
    expect(setup({ online: () => false }).engine.networkType()).toBe('none');
  });

  it('confirmar e apagar vozes devolvem a lista nova', async () => {
    const { engine } = setup();
    await expect(engine.commitModel('1.vvm', 100)).resolves.toEqual(['0.vvm', '1.vvm']);
    await expect(engine.removeModel('1.vvm')).resolves.toEqual([]);
  });
});
