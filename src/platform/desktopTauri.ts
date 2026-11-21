import { BaseDirectory, copyFile, exists, mkdir, readDir, remove } from '@tauri-apps/plugin-fs';
import { load } from '@tauri-apps/plugin-store';
import type { DesktopFs, DesktopStorageDeps } from './desktopStorage';

const base = { baseDir: BaseDirectory.AppData } as const;

/** Arquivos na pasta de dados do app (AppData\Roaming\com.edi.mojidojo), pelo plugin fs do Tauri. */
export const tauriFs: DesktopFs = {
  exists: (path) => exists(path, base),
  copy: (from, to) => copyFile(from, to, { fromPathBaseDir: BaseDirectory.AppData, toPathBaseDir: BaseDirectory.AppData }),
  remove: (path) => remove(path, base),
  list: async (dir) => (await readDir(dir, base)).map((entry) => entry.name),
  mkdir: (dir) => mkdir(dir, { ...base, recursive: true }),
};

/** Dependências reais do armazenamento do Windows (plugin store, plugin fs, relógio e timers do navegador). */
export const tauriStorageDeps = (version: string): DesktopStorageDeps => ({
  openStore: async (file) => {
    const store = await load(file, { defaults: {}, autoSave: false });
    return {
      entries: () => store.entries<unknown>(),
      set: (key, value) => store.set(key, value),
      delete: (key) => store.delete(key),
      save: () => store.save(),
    };
  },
  fs: tauriFs,
  version,
  now: () => new Date(),
  schedule: (run, ms) => setTimeout(run, ms),
  cancel: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  report: (message, error) => console.warn(`[armazenamento] ${message}`, error),
});
