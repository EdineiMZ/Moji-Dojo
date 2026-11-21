/**
 * Interfaces da camada de plataforma. O resto do app só conversa com elas; cada plataforma tem a sua implementação
 * (celular: módulos do Expo; Windows: Tauri). As de armazenamento, vibração, links, arquivos e versão já estão em uso.
 * As de voz, gravação, notificações e atualização são o contrato provisório, ajustado quando cada uma for implementada.
 */

/** Armazenamento chave/valor **síncrono** (o app lê o progresso na primeira renderização, sem tela "zerada"). */
export interface SyncKeyValueStorage {
  getItem: (name: string) => string | null;
  setItem: (name: string, value: string) => void;
  removeItem: (name: string) => void;
}

export type HapticKind = 'success' | 'error' | 'light';

export interface HapticsAdapter {
  /** Dispara a vibração. No desktop não faz nada. Pode rejeitar (aparelho sem vibrador): quem chama ignora. */
  pulse: (kind: HapticKind) => Promise<void>;
}

export interface LinksAdapter {
  /** Abre um endereço no navegador padrão. */
  openUrl: (url: string) => Promise<void>;
}

/**
 * O que aconteceu ao enviar ou salvar um arquivo de texto:
 * - `file`: o arquivo foi compartilhado (celular);
 * - `saved`: o arquivo foi salvo onde a pessoa escolheu (desktop);
 * - `text`: o compartilhamento de arquivo não existe aqui e o conteúdo foi enviado como texto;
 * - `text-after-error`: o arquivo falhou e o conteúdo foi enviado como texto;
 * - `cancelled`: a pessoa fechou a janela sem escolher nada.
 */
export type FileOutcome = 'file' | 'saved' | 'text' | 'text-after-error' | 'cancelled';

export interface TextFileRequest {
  /** Nome sugerido (ex.: "moji-dojo-anki.txt"). */
  name: string;
  text: string;
  mimeType: string;
  /** Título da folha de compartilhar ou da janela de salvar. */
  title: string;
  /** Extensões oferecidas na janela de salvar do desktop (sem o ponto). */
  extensions?: readonly string[];
}

export interface FilesAdapter {
  /** Compartilha um texto (a folha de compartilhar do Android; no desktop, copia ou salva). */
  shareText: (message: string) => Promise<void>;
  /** Entrega um arquivo de texto à pessoa. */
  saveTextFile: (request: TextFileRequest) => Promise<FileOutcome>;
  /** Abre a janela de escolher um arquivo de texto e devolve o conteúdo (null se cancelar). Só existe no desktop. */
  pickTextFile?: (extensions: readonly string[]) => Promise<string | null>;
}

export interface AppInfoAdapter {
  /** Versão instalada (`expo.version` do app.json). */
  version: () => string;
}

/** Contrato provisório: voz (TTS). */
export interface TtsAdapter {
  speak: (text: string, options: { language: string; rate: number; voiceId?: string }) => Promise<void>;
  stop: () => Promise<void>;
  /** Vozes instaladas; no desktop a lista carrega de forma assíncrona. */
  listVoices: () => Promise<readonly { id: string; name: string; language: string }[]>;
}

/** Contrato provisório: gravação de voz. */
export interface RecorderAdapter {
  requestPermission: () => Promise<'granted' | 'denied' | 'no-device'>;
  start: () => Promise<void>;
  stop: () => Promise<{ uri: string } | null>;
}

/** Contrato provisório: lembretes. */
export interface NotificationsAdapter {
  requestPermission: () => Promise<boolean>;
  schedule: (reminders: readonly { at: Date; title: string; body: string }[]) => Promise<number>;
  cancelAll: () => Promise<void>;
}

/** Contrato provisório: atualização do app. No celular o aviso é só um link; no desktop o Tauri baixa e instala. */
export interface UpdaterAdapter {
  check: () => Promise<{ version: string; notes: string } | null>;
  install: () => Promise<void>;
}
