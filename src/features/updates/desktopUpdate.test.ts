import { checkDesktopUpdate, type DesktopUpdater } from './desktopUpdate';

const handle = (version: string, notes = 'Novidades da versão') => ({ version, notes, install: jest.fn(async () => undefined) });

describe('atualizador do Windows', () => {
  it('há versão nova: devolve a versão, as notas e como instalar', async () => {
    const found = handle('2.47.0', '  Várias melhorias.  ');
    const updater: DesktopUpdater = { check: async () => found };
    const result = await checkDesktopUpdate(updater);
    expect(result.status).toBe('newer');
    if (result.status !== 'newer') return;
    expect(result.release).toMatchObject({ version: '2.47.0', notes: 'Várias melhorias.', apkUrl: null });
    expect(result.release.pageUrl).toContain('github.com/EdineiMZ/Moji-Dojo');
    await result.install(() => undefined);
    expect(found.install).toHaveBeenCalledTimes(1);
  });

  it('já está na versão mais nova', async () => {
    await expect(checkDesktopUpdate({ check: async () => null })).resolves.toEqual({ status: 'current' });
  });

  it('offline, 404 ou assinatura inválida viram "error" e nunca lançam', async () => {
    for (const failure of [new Error('network'), 'sem release', { code: 404 }]) {
      await expect(
        checkDesktopUpdate({
          check: async () => {
            throw failure;
          },
        }),
      ).resolves.toEqual({ status: 'error' });
    }
  });

  it('as notas são cortadas para caber no aviso', async () => {
    const result = await checkDesktopUpdate({ check: async () => handle('3.0.0', 'x'.repeat(2000)) });
    expect(result.status === 'newer' && result.release.notes.length).toBe(600);
  });
});
