import { getDesktopStorage } from './desktopStorage';
import type { SyncKeyValueStorage } from './types';

/** Só o que o armazenamento precisa do `localStorage` (separado para testar sem navegador). */
export interface WebBackend {
  getItem: (name: string) => string | null;
  setItem: (name: string, value: string) => void;
  removeItem: (name: string) => void;
}

/**
 * Armazenamento do web: usa o backend dado (o `localStorage`) e, se ele não existir ou lançar erro (modo privado,
 * cota cheia), guarda em memória, então o app segue funcionando. No Windows este arquivo ganha o espelho do Tauri.
 */
export function createWebStorage(backend: WebBackend | null): SyncKeyValueStorage {
  const memory = new Map<string, string>();
  return {
    getItem: (name) => {
      try {
        const value = backend?.getItem(name);
        if (value !== undefined && value !== null) return value;
      } catch {
        // cai para a memória
      }
      return memory.get(name) ?? null;
    },
    setItem: (name, value) => {
      memory.set(name, value);
      try {
        backend?.setItem(name, value);
      } catch {
        // fica só na memória desta abertura
      }
    },
    removeItem: (name) => {
      memory.delete(name);
      try {
        backend?.removeItem(name);
      } catch {
        // nada a apagar
      }
    },
  };
}

const local = (): WebBackend | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

/** No Windows usa o armazenamento em arquivo (carregado pelo `bootPlatform` antes de o app abrir); no navegador, o localStorage. */
export const kvStorage: SyncKeyValueStorage = createWebStorage(getDesktopStorage()?.backend ?? local());
