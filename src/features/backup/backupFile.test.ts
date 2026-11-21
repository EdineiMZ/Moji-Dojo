import { createProgressStore } from '@/store/progressStore';
import { APP_BACKUP_PREFIX, BACKUP_PREFIX, exportBackup, parseBackup } from './backup';
import { backupFileName, decodeBackupFile, encodeBackupFile } from './backupFile';

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
};

const NOW = new Date(2026, 10, 21, 10, 0, 0);

/** Um progresso com revisões, lições e dias, como o de quem já estudou um pouco. */
function studiedStore() {
  const store = createProgressStore(memory());
  const s = store.getState();
  s.replaceProgress({
    srs: { あ: { b: 2, due: NOW.getTime() + 86_400_000 }, い: { b: 1, due: NOW.getTime() } },
    lessons: { 'hira:L0': true },
    stats: { あ: { c: 4, w: 1 } },
    days: ['2026-11-19', '2026-11-20', '2026-11-21'],
  });
  return store;
}

const snapshotOf = (store: ReturnType<typeof studiedStore>) => {
  const { srs, lessons, stats, days } = store.getState();
  return { srs, lessons, stats, days };
};

describe('arquivo de backup (.mojidojo)', () => {
  it('o nome sugerido leva a data e a extensão', () => {
    expect(backupFileName(NOW)).toBe('moji-dojo-2026-11-21.mojidojo');
  });

  it('o conteúdo do arquivo é o código, com quebra de linha no fim', () => {
    expect(encodeBackupFile(' MDJ1:abc ')).toBe('MDJ1:abc\n');
  });

  it('lê o código do arquivo: com quebra de linha, espaços, BOM e texto antes', () => {
    expect(decodeBackupFile('MDJ1:abcdef\n')).toBe('MDJ1:abcdef');
    expect(decodeBackupFile('﻿MDJ1:abc\r\ndef\r\n')).toBe('MDJ1:abcdef');
    expect(decodeBackupFile('Meu backup:\nNDJ1:xyz123\n')).toBe('NDJ1:xyz123');
  });

  it('arquivo sem código devolve null', () => {
    expect(decodeBackupFile('')).toBeNull();
    expect(decodeBackupFile('qualquer outro texto')).toBeNull();
    expect(decodeBackupFile('MDJ1:')).toBeNull();
  });

  describe('ida e volta (celular ⇄ computador)', () => {
    it('exportar no celular, salvar em arquivo, abrir no PC e importar dá o mesmo progresso', () => {
      const phone = studiedStore();
      const code = exportBackup(phone.getState(), NOW);
      expect(code.startsWith(APP_BACKUP_PREFIX)).toBe(true);

      const fileText = encodeBackupFile(code);
      const read = decodeBackupFile(fileText);
      expect(read).toBe(code);

      const parsed = parseBackup(read as string, NOW.getTime());
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) return;
      const pc = createProgressStore(memory());
      pc.getState().replaceProgress(parsed.snapshot, parsed.extras);
      expect(snapshotOf(pc)).toEqual(snapshotOf(phone));
    });

    it('e de volta: exportar no PC e importar no celular', () => {
      const pc = studiedStore();
      const parsed = parseBackup(decodeBackupFile(encodeBackupFile(exportBackup(pc.getState(), NOW))) as string, NOW.getTime());
      if (!parsed.ok) throw new Error('backup do PC não abriu');
      const phone = createProgressStore(memory());
      phone.getState().replaceProgress(parsed.snapshot, parsed.extras);
      const again = parseBackup(exportBackup(phone.getState(), NOW), NOW.getTime());
      expect(again.ok).toBe(true);
      expect(snapshotOf(phone)).toEqual(snapshotOf(pc));
    });

    it('o formato antigo NDJ1: dentro de um arquivo também abre', () => {
      const legacy = BACKUP_PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify({ srs: { あ: { b: 2, due: NOW.getTime() } }, lessons: { 'hira:L0': true }, stats: {}, days: ['2026-11-21'] }))));
      const code = decodeBackupFile(`${legacy}\n`);
      expect(code).toBe(legacy);
      expect(parseBackup(code as string, NOW.getTime()).ok).toBe(true);
    });

    it('um backup de uma versão mais nova é recusado com mensagem, não importado pela metade', () => {
      const future = APP_BACKUP_PREFIX + btoa(JSON.stringify({ v: 999, srs: {}, lessons: {}, stats: {}, days: [] }));
      const parsed = parseBackup(future, NOW.getTime());
      expect(parsed.ok).toBe(false);
    });
  });
});
