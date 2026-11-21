import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { isDesktop } from './isDesktop';
import { createDesktopVoicevox } from './voicevoxDesktop';
import type { VoicevoxEngine } from './voicevoxTypes';

/** No app de Windows o motor roda em Rust; no navegador comum não há motor (a voz do sistema continua valendo). */
export const voicevoxEngine: VoicevoxEngine | null = isDesktop()
  ? createDesktopVoicevox({
      invoke: (command, args) => invoke(command, args),
      listen: (event, handler) => listen<{ file: string; bytes: number }>(event, (e) => handler(e.payload)),
      audioUrl: (wav) => URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })),
      revokeUrl: (url) => URL.revokeObjectURL(url),
      online: () => navigator.onLine,
    })
  : null;
