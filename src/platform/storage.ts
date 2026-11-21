import Storage from 'expo-sqlite/kv-store';
import type { SyncKeyValueStorage } from './types';

/**
 * Armazenamento do celular: SQLite (expo-sqlite/kv-store) pela API síncrona, então os dados já estão carregados na
 * primeira renderização. No Windows este arquivo é trocado por `storage.web.ts`.
 */
export const kvStorage: SyncKeyValueStorage = {
  getItem: (name) => Storage.getItemSync(name),
  setItem: (name, value) => Storage.setItemSync(name, value),
  removeItem: (name) => {
    Storage.removeItemSync(name);
  },
};
