import { requireOptionalNativeModule } from 'expo';
import type { VoicevoxEngine } from './voicevoxTypes';

/** O módulo nativo só existe no APK gerado com o VOICEVOX; no Expo Go e nos testes ele é null. */
export const voicevoxEngine: VoicevoxEngine | null = requireOptionalNativeModule<VoicevoxEngine>('Voicevox');
