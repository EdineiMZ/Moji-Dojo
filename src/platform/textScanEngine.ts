import { requireOptionalNativeModule } from 'expo';

/** O leitor de texto de fotos: o módulo nativo (ML Kit) no Android; no Windows, o OCR do próprio sistema. */
export interface TextScanEngine {
  recognize(uri: string): Promise<{ text: string; lines: string[] }>;
}

/** O módulo nativo só existe no APK gerado com ele; no Expo Go e nos testes é null. */
export const textScanEngine: TextScanEngine | null = requireOptionalNativeModule<TextScanEngine>('TextScan');

/** Mensagem quando a plataforma não tem o leitor. */
export const NO_SCANNER_HELP = 'Este app foi gerado sem o leitor de texto da câmera.';
