import * as SecureStore from 'expo-secure-store';

/** Segredos (chaves de API) guardados com a proteção do sistema: no Android, o Keystore. */
export interface SecretStore {
  get: (name: string) => Promise<string | null>;
  set: (name: string, value: string) => Promise<void>;
  remove: (name: string) => Promise<void>;
}

export const secrets: SecretStore = {
  get: (name) => SecureStore.getItemAsync(name),
  set: (name, value) => SecureStore.setItemAsync(name, value),
  remove: (name) => SecureStore.deleteItemAsync(name),
};

/** Como o texto das telas chama o lugar onde a chave fica. */
export const SECRET_STORE_LABEL = 'armazenamento seguro do Android';
