import { tauriFiles } from './filesTauri';
import { isDesktop } from './isDesktop';
import type { FileOutcome, FilesAdapter, TextFileRequest } from './types';

/** O que o adapter precisa do navegador: separado para ser testado com mocks. */
export interface WebFilesDeps {
  /** Dispara o download de um arquivo (o navegador salva na pasta de downloads). */
  download: (name: string, text: string, mimeType: string) => void;
  /** Folha de compartilhar do navegador, se existir. */
  share?: (message: string) => Promise<void>;
  copy?: (message: string) => Promise<void>;
}

/** Web: salvar vira download; compartilhar usa a folha do navegador ou copia o texto. */
export function createWebFiles(deps: WebFilesDeps): FilesAdapter {
  return {
    shareText: async (message) => {
      if (deps.share) {
        try {
          await deps.share(message);
          return;
        } catch {
          // fechou a folha ou não é permitido: copia
        }
      }
      await deps.copy?.(message);
    },
    saveTextFile: async (request: TextFileRequest): Promise<FileOutcome> => {
      try {
        deps.download(request.name, request.text, request.mimeType);
        return 'saved';
      } catch {
        await deps.copy?.(request.text);
        return 'text-after-error';
      }
    },
  };
}

const browserFiles: FilesAdapter = createWebFiles({
  download: (name, text, mimeType) => {
    const url = URL.createObjectURL(new Blob([text], { type: `${mimeType};charset=utf-8` }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  share: typeof navigator !== 'undefined' && 'share' in navigator ? (message) => navigator.share({ text: message }) : undefined,
  copy: typeof navigator !== 'undefined' && navigator.clipboard ? (message) => navigator.clipboard.writeText(message) : undefined,
});

/** No app de Windows usa as janelas do sistema; no navegador, download e área de transferência. */
export const files: FilesAdapter = isDesktop() ? tauriFiles : browserFiles;
