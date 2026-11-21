import type { VoicevoxEngine, VoicevoxSpeaker } from './voicevoxTypes';

/** O que o adaptador precisa do Tauri e do navegador: separado para ser testado com mocks. */
export interface VoicevoxDesktopDeps {
  /** Chama um comando em Rust. Falhas chegam como `{ code, message }`. */
  invoke: <T>(command: string, args?: Record<string, unknown>) => Promise<T>;
  /** Escuta um evento do Rust; devolve (já ou depois) a função que para de escutar. */
  listen: (event: string, handler: (payload: { file: string; bytes: number }) => void) => Promise<() => void>;
  /** Cria um endereço de áudio a partir dos bytes do WAV. */
  audioUrl: (wav: ArrayBuffer) => string;
  /** Libera um endereço de áudio criado antes. */
  revokeUrl: (url: string) => void;
  online: () => boolean;
}

/** Erro com o código vindo do Rust ("CANCELLED", "NETWORK", "BAD_HASH"...), no formato que a tela já entende. */
export class VoicevoxError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const asError = (e: unknown): Error => {
  if (e instanceof Error) return e;
  const data = e as { code?: unknown; message?: unknown } | string | null;
  if (typeof data === 'string') return new VoicevoxError('UNKNOWN', data);
  return new VoicevoxError(typeof data?.code === 'string' ? data.code : 'UNKNOWN', typeof data?.message === 'string' ? data.message : 'Erro desconhecido.');
};

/** Quantos áudios sintetizados ficam com o endereço vivo (os mais antigos são liberados). */
const KEEP_URLS = 24;

/** O motor do VOICEVOX do Windows: cada função chama o comando equivalente em Rust (desktop/src-tauri/src/voicevox.rs). */
export function createDesktopVoicevox(deps: VoicevoxDesktopDeps): VoicevoxEngine {
  let partial: Record<string, number> = {};
  const urls: string[] = [];

  const call = async <T>(command: string, args?: Record<string, unknown>): Promise<T> => {
    try {
      return await deps.invoke<T>(command, args);
    } catch (e) {
      throw asError(e);
    }
  };
  const refreshPartial = async (): Promise<void> => {
    try {
      partial = await call<Record<string, number>>('vv_partial_bytes');
    } catch {
      partial = {};
    }
  };

  return {
    isInstalled: () => call<boolean>('vv_is_installed'),
    modelsPath: () => call<string>('vv_models_path'),
    installedModels: async () => {
      await refreshPartial();
      return call<string[]>('vv_installed_models');
    },
    commitModel: async (name, expectedBytes) => {
      const list = await call<string[]>('vv_commit_model', { name, expectedBytes });
      await refreshPartial();
      return list;
    },
    downloadModel: async (name, url, expectedBytes, sha256) => {
      try {
        await call<void>('vv_download_model', { name, url, expectedBytes, sha256 });
      } finally {
        await refreshPartial();
      }
    },
    cancelDownload: () => {
      void call<void>('vv_cancel_download').catch(() => undefined);
    },
    partialBytes: () => partial,
    networkType: () => (deps.online() ? 'wifi' : 'none'),
    addListener: (_event, listener) => {
      const stop = deps.listen('vv-download-progress', listener);
      return { remove: () => void stop.then((off) => off()).catch(() => undefined) };
    },
    removeModel: async (name) => {
      const list = await call<string[]>('vv_remove_model', { name });
      await refreshPartial();
      return list;
    },
    prepare: () => call<VoicevoxSpeaker[]>('vv_prepare'),
    synthesize: async (text, styleId, speed, pitch, intonation) => {
      const wav = await call<ArrayBuffer>('vv_synthesize', { text, styleId, speed, pitch, intonation });
      const url = deps.audioUrl(wav);
      urls.push(url);
      while (urls.length > KEEP_URLS) {
        const old = urls.shift();
        if (old) deps.revokeUrl(old);
      }
      return url;
    },
    clearCache: () => call<void>('vv_clear_cache'),
  };
}
