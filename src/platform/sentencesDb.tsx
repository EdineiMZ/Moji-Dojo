import type { ReactNode } from 'react';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import type { SentenceDb } from '@/features/sentences/query';

/** O nome muda quando o banco muda: o expo-sqlite só copia o arquivo do app se ainda não existir um com esse nome. */
const DATABASE = 'sentences-v1.db';

/** Celular: o banco de frases é um arquivo SQLite empacotado como asset, aberto com o expo-sqlite. */
export function SentenceDbProvider({ children }: { children: ReactNode }) {
  return (
    <SQLiteProvider databaseName={DATABASE} assetSource={{ assetId: require('../../assets/sentences.db') }}>
      {children}
    </SQLiteProvider>
  );
}

export function useSentenceDb(): SentenceDb {
  return useSQLiteContext();
}
