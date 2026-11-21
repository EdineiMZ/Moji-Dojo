import { invoke } from '@tauri-apps/api/core';
import { isDesktop } from './isDesktop';
import type { TextScanEngine } from './textScanEngine';

export type { TextScanEngine };

export const NO_SCANNER_HELP = 'O leitor de texto só existe no app de Windows.';

/** Mensagem com o guia quando o Windows não tem o japonês instalado para ler texto. */
export const OCR_LANGUAGE_HELP =
  'O Windows ainda não tem o reconhecimento de texto em japonês. Instale em Configurações → Hora e idioma → Idioma e região → Adicionar um idioma → Japonês (日本語), marcando “Reconhecimento óptico de caracteres” (ou “Reconhecimento de texto”). Reinicie o Moji Dojo depois.';

const errorMessage = (e: unknown): string => {
  const data = e as { code?: string; message?: string } | undefined;
  if (data?.code === 'LANGUAGE_MISSING') return OCR_LANGUAGE_HELP;
  if (data?.code === 'IMAGE_TOO_BIG') return data.message ?? 'A imagem é grande demais.';
  if (data?.code === 'BAD_IMAGE') return 'Não consegui abrir essa imagem. Use um arquivo PNG ou JPEG.';
  return data?.message ?? 'Não consegui ler a imagem.';
};

/** Windows: o endereço da imagem escolhida (blob:) vira bytes e vai ao OCR do sistema (Windows.Media.Ocr), no próprio computador. */
export const textScanEngine: TextScanEngine | null = isDesktop()
  ? {
      recognize: async (uri) => {
        const bytes = new Uint8Array(await (await fetch(uri)).arrayBuffer());
        try {
          return await invoke<{ text: string; lines: string[] }>('ocr_recognize', bytes, { headers: { lang: 'ja' } });
        } catch (e) {
          throw new Error(errorMessage(e));
        }
      },
    }
  : null;
