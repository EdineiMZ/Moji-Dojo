import { Linking } from 'react-native';
import { links } from '@/platform/links';
import { isWebPlatform } from '@/theme/desktop';

/** Abre os ajustes de fala: no Windows, a página Fala das Configurações; no Android, os de conversão de texto em voz (ou, se não der, os do app). */
export async function openVoiceSettings(): Promise<void> {
  if (isWebPlatform) {
    await links.openUrl('ms-settings:speech');
    return;
  }
  try {
    await Linking.sendIntent('com.android.settings.TTS_SETTINGS');
  } catch {
    await Linking.openSettings();
  }
}
