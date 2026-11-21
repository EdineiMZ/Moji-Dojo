import { useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { isDesktop } from './isDesktop';
import { hasMicrophone } from './microphone';

/**
 * Windows: a fala vira texto pelo reconhecimento do próprio sistema (Windows.Media.SpeechRecognition, comando speech_listen em Rust).
 * O WebView2 não oferece a Web Speech API de verdade (ela falha com "not-allowed"), então este módulo imita a parte do
 * expo-speech-recognition que o app usa: start/stop, isRecognitionAvailable, requestPermissionsAsync e os eventos result/end/error.
 */
export const NO_RECOGNITION_HELP = 'O reconhecimento de fala só existe no app de Windows.';

interface ResultEvent {
  isFinal: boolean;
  results: { transcript: string }[];
}
interface ErrorEvent {
  error: string;
  message?: string;
}
interface Events {
  result: ResultEvent;
  end: undefined;
  error: ErrorEvent;
}
type Name = keyof Events;
type Handler<N extends Name> = (event: Events[N]) => void;

const handlers: { [N in Name]: Set<Handler<N>> } = { result: new Set(), end: new Set(), error: new Set() };

function emit<N extends Name>(name: N, event: Events[N]): void {
  for (const handler of [...handlers[name]]) (handler as Handler<N>)(event);
}

/** Código do Rust → código que as telas já entendem (mais dois novos, com guia próprio). */
export const mapSpeechError = (code: string | undefined): string => {
  switch (code) {
    case 'NO_SPEECH':
      return 'no-speech';
    case 'NO_MICROPHONE':
      return 'not-allowed';
    case 'LANGUAGE_MISSING':
      return 'language-not-supported';
    case 'SERVICE_NOT_ALLOWED':
      return 'service-not-allowed';
    default:
      return 'unknown';
  }
};

let session = 0;

async function run(lang: string): Promise<void> {
  const mine = ++session;
  try {
    const text = await invoke<string>('speech_listen', { lang });
    if (mine === session && text.trim() !== '') emit('result', { isFinal: true, results: [{ transcript: text }] });
  } catch (e) {
    if (mine === session) emit('error', { error: mapSpeechError((e as { code?: string } | undefined)?.code), message: (e as { message?: string } | undefined)?.message });
  } finally {
    if (mine === session) emit('end', undefined);
  }
}

export const ExpoSpeechRecognitionModule = {
  isRecognitionAvailable: (): boolean => isDesktop(),
  requestPermissionsAsync: async (): Promise<{ granted: boolean }> => ({ granted: await hasMicrophone() }),
  start: (options: { lang?: string }): void => {
    void run(options.lang ?? 'ja-JP');
  },
  /** Parar descarta o que vier do Windows (o reconhecimento termina sozinho depois de um silêncio). */
  stop: (): void => {
    session += 1;
    emit('end', undefined);
  },
};

export function useSpeechRecognitionEvent<N extends Name>(name: N, handler: Handler<N>): void {
  useEffect(() => {
    handlers[name].add(handler);
    return () => {
      handlers[name].delete(handler);
    };
  }, [name, handler]);
}
