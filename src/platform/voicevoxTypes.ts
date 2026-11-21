/** Um estilo de voz (tom) de um personagem do VOICEVOX. */
export interface VoicevoxStyle {
  id: number;
  name: string;
}

export interface VoicevoxSpeaker {
  name: string;
  styles: readonly VoicevoxStyle[];
}

/**
 * O motor do VOICEVOX de cada plataforma: o módulo nativo no Android e, no Windows, os comandos em Rust do Tauri.
 * As funções síncronas leem um espelho em memória que as assíncronas mantêm atualizado.
 */
export interface VoicevoxEngine {
  /** O motor (DLL/biblioteca e dicionário) está dentro do app? */
  isInstalled(): Promise<boolean>;
  modelsPath(): Promise<string>;
  installedModels(): Promise<string[]>;
  commitModel(name: string, expectedBytes: number): Promise<string[]>;
  /** Baixa para "<nome>.part" (continuando de onde parou) e confere o SHA-256; lança erro com `code` ("CANCELLED", "NETWORK", "BAD_HASH"...). */
  downloadModel(name: string, url: string, expectedBytes: number, sha256: string): Promise<void>;
  cancelDownload(): void;
  /** Bytes já baixados de cada voz interrompida. */
  partialBytes(): Record<string, number>;
  networkType(): 'wifi' | 'cellular' | 'none';
  addListener(event: 'onDownloadProgress', listener: (e: { file: string; bytes: number }) => void): { remove: () => void };
  removeModel(name: string): Promise<string[]>;
  prepare(): Promise<VoicevoxSpeaker[]>;
  /** Sintetiza e devolve o endereço do áudio (file:// no Android; blob: no Windows). */
  synthesize(text: string, styleId: number, speed: number, pitch: number, intonation: number): Promise<string>;
  clearCache(): Promise<void>;
}
