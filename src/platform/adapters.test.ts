import * as Haptics from 'expo-haptics';
import { Linking } from 'react-native';
import { appInfo } from './appInfo';
import { haptics } from './haptics';
import { links, openLink } from './links';
import { kvStorage } from './storage';

jest.mock('expo-sqlite/kv-store', () => {
  const mem = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItemSync: (k: string) => mem.get(k) ?? null,
      setItemSync: (k: string, v: string) => void mem.set(k, v),
      removeItemSync: (k: string) => void mem.delete(k),
    },
  };
});
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
  ImpactFeedbackStyle: { Light: 'light' },
}));


describe('adapters do celular', () => {
  it('armazenamento: grava, lê e apaga', () => {
    expect(kvStorage.getItem('k')).toBeNull();
    kvStorage.setItem('k', 'v');
    expect(kvStorage.getItem('k')).toBe('v');
    kvStorage.removeItem('k');
    expect(kvStorage.getItem('k')).toBeNull();
  });

  it('vibração: cada tipo chama o motor certo', async () => {
    await haptics.pulse('success');
    await haptics.pulse('error');
    await haptics.pulse('light');
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
    expect(Haptics.notificationAsync).toHaveBeenCalledWith('error');
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
  });

  it('links: abre o endereço e o atalho ignora falhas', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('sem navegador'));
    expect(() => openLink('https://exemplo.com')).not.toThrow();
    await Promise.resolve();
    expect(open).toHaveBeenCalledWith('https://exemplo.com');
    open.mockResolvedValueOnce(undefined as never);
    await expect(links.openUrl('https://exemplo.com/2')).resolves.toBeUndefined();
    open.mockRestore();
  });

  it('versão: vem do app.json', () => {
    expect(appInfo.version()).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
