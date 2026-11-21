import { invoke } from '@tauri-apps/api/core';
import { isDesktop } from './isDesktop';
import type { SecretStore } from './secrets';

export type { SecretStore };

/** Windows: o Gerenciador de Credenciais (comandos secret_* em Rust). Fora do app de Windows não há onde guardar com segurança, então falha. */
export const secrets: SecretStore = {
  get: async (name) => {
    if (!isDesktop()) throw new Error('Sem armazenamento seguro neste ambiente.');
    return (await invoke<string | null>('secret_get', { name })) ?? null;
  },
  set: async (name, value) => {
    if (!isDesktop()) throw new Error('Sem armazenamento seguro neste ambiente.');
    await invoke('secret_set', { name, value });
  },
  remove: async (name) => {
    if (!isDesktop()) throw new Error('Sem armazenamento seguro neste ambiente.');
    await invoke('secret_remove', { name });
  },
};

export const SECRET_STORE_LABEL = 'Gerenciador de Credenciais do Windows';
