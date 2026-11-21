import { Share } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { FileOutcome, FilesAdapter, TextFileRequest } from './types';

/** O que o adapter precisa do sistema: separado para ser testado com mocks. */
export interface FilesDeps {
  /** Grava o texto num arquivo temporário e devolve o endereço dele. */
  writeTemp: (name: string, text: string) => string;
  sharingAvailable: () => Promise<boolean>;
  shareFile: (uri: string, mimeType: string, title: string) => Promise<void>;
  shareMessage: (message: string) => Promise<unknown>;
}

/** Celular: grava o arquivo no cache e abre a folha de compartilhar; se algo falhar, envia o texto como mensagem. */
export function createMobileFiles(deps: FilesDeps): FilesAdapter {
  return {
    shareText: async (message) => {
      await deps.shareMessage(message);
    },
    saveTextFile: async (request: TextFileRequest): Promise<FileOutcome> => {
      try {
        const uri = deps.writeTemp(request.name, request.text);
        if (await deps.sharingAvailable()) {
          await deps.shareFile(uri, request.mimeType, request.title);
          return 'file';
        }
        await deps.shareMessage(request.text);
        return 'text';
      } catch {
        // Se o arquivo não puder ser criado ou enviado, o texto ainda pode ser compartilhado como mensagem.
        deps.shareMessage(request.text).catch(() => undefined);
        return 'text-after-error';
      }
    },
  };
}

export const files: FilesAdapter = createMobileFiles({
  writeTemp: (name, text) => {
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    file.write(text);
    return file.uri;
  },
  sharingAvailable: () => Sharing.isAvailableAsync(),
  shareFile: (uri, mimeType, title) => Sharing.shareAsync(uri, { mimeType, dialogTitle: title }),
  shareMessage: (message) => Share.share({ message }),
});
