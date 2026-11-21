import Constants from 'expo-constants';
import { getDesktopVersion } from './desktopVersion';
import type { AppInfoAdapter } from './types';

/** Windows: a versão é a do instalador (Tauri); no navegador comum, a do app.json. */
export const appInfo: AppInfoAdapter = {
  version: () => getDesktopVersion() ?? Constants.expoConfig?.version ?? '0.0.0',
};
