// Reconhecimento de fala: no celular é o expo-speech-recognition (serviço de fala do Android). No Windows, ver speechRecognition.web.ts.
export { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';

/** O que dizer quando o aparelho não tem reconhecimento de fala. */
export const NO_RECOGNITION_HELP = 'Este aparelho não tem reconhecimento de fala disponível (precisa do app Google).';
