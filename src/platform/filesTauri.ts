import { open, save } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';
import type { FileOutcome, FilesAdapter, TextFileRequest } from './types';

/** O que o adapter do Windows precisa do sistema: separado para ser testado com mocks. */
export interface TauriFilesDeps {
  /** Janela "Salvar como". Devolve o caminho escolhido ou null se a pessoa cancelou. */
  pickSavePath: (defaultName: string, title: string, extensions: readonly string[]) => Promise<string | null>;
  /** Janela "Abrir". Devolve o caminho escolhido ou null. */
  pickOpenPath: (extensions: readonly string[]) => Promise<string | null>;
  writeText: (path: string, text: string) => Promise<void>;
  readText: (path: string) => Promise<string>;
  copy: (message: string) => Promise<void>;
}

/** Windows: salvar e abrir pelas janelas do sistema; compartilhar copia o texto. */
export function createTauriFiles(deps: TauriFilesDeps): FilesAdapter {
  return {
    shareText: (message) => deps.copy(message),
    saveTextFile: async (request: TextFileRequest): Promise<FileOutcome> => {
      const path = await deps.pickSavePath(request.name, request.title, request.extensions ?? ['txt']);
      if (path === null) return 'cancelled';
      try {
        await deps.writeText(path, request.text);
        return 'saved';
      } catch {
        // Sem permissão na pasta escolhida: ao menos o conteúdo vai para a área de transferência.
        await deps.copy(request.text).catch(() => undefined);
        return 'text-after-error';
      }
    },
    pickTextFile: async (extensions) => {
      const path = await deps.pickOpenPath(extensions);
      return path === null ? null : deps.readText(path);
    },
  };
}

export const tauriFiles: FilesAdapter = createTauriFiles({
  pickSavePath: (defaultPath, title, extensions) => save({ defaultPath, title, filters: [{ name: title, extensions: [...extensions] }] }),
  pickOpenPath: async (extensions) => {
    const picked = await open({ multiple: false, directory: false, filters: [{ name: 'Backup do Moji Dojo', extensions: [...extensions] }] });
    return typeof picked === 'string' ? picked : null;
  },
  writeText: (path, text) => writeTextFile(path, text),
  readText: (path) => readTextFile(path),
  copy: (message) => navigator.clipboard.writeText(message),
});
