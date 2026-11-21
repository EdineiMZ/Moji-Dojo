import Constants from 'expo-constants';
import type { AppInfoAdapter } from './types';

/** Versão instalada, lida do app.json. */
export const appInfo: AppInfoAdapter = {
  version: () => Constants.expoConfig?.version ?? '0.0.0',
};
