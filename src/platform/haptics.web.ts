import type { HapticsAdapter } from './types';

/** No computador não há vibração: não faz nada. */
export const haptics: HapticsAdapter = {
  pulse: () => Promise.resolve(),
};
