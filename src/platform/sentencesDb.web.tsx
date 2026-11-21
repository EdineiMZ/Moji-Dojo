import type { ReactNode } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { SentenceDb } from '@/features/sentences/query';

/** Windows: o mesmo banco do celular, aberto só para leitura pelo Rust (comando sentences_query). Nada a carregar na tela. */
export function SentenceDbProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

const desktopDb: SentenceDb = {
  getAllAsync: <T,>(sql: string, params: (string | number)[]) => invoke<T[]>('sentences_query', { sql, params }),
};

export function useSentenceDb(): SentenceDb {
  return desktopDb;
}
