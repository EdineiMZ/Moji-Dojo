import { APP_BACKUP_PREFIX, BACKUP_PREFIX } from './backup';

/** Extensão do arquivo de backup do computador (sem o ponto). O conteúdo é o próprio código de backup, em texto. */
export const BACKUP_FILE_EXTENSION = 'mojidojo';

const pad = (n: number) => String(n).padStart(2, '0');

/** Nome sugerido na janela de salvar, ex.: "moji-dojo-2026-11-21.mojidojo". */
export const backupFileName = (date: Date = new Date()): string =>
  `moji-dojo-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.${BACKUP_FILE_EXTENSION}`;

/** O texto que vai dentro do arquivo: o código de backup (MDJ1:) e uma quebra de linha no fim. */
export const encodeBackupFile = (code: string): string => `${code.trim()}\n`;

/**
 * Tira o código de dentro do conteúdo do arquivo. Aceita MDJ1: e o formato antigo NDJ1:, ignora quebras de linha,
 * espaços e a marca de ordem de bytes do início (alguns editores do Windows a acrescentam). Devolve null se não achar nada.
 */
export function decodeBackupFile(text: string): string | null {
  const clean = text.replace(/^﻿/, '').trim();
  const start = [APP_BACKUP_PREFIX, BACKUP_PREFIX].map((p) => clean.indexOf(p)).filter((i) => i >= 0);
  if (start.length === 0) return null;
  const code = clean.slice(Math.min(...start)).replace(/\s+/g, '');
  return code.length > APP_BACKUP_PREFIX.length ? code : null;
}
