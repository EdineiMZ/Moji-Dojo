import * as Haptics from 'expo-haptics';
import type { HapticsAdapter } from './types';

/** Vibração do celular (expo-haptics). */
export const haptics: HapticsAdapter = {
  pulse: (kind) => {
    if (kind === 'success') return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (kind === 'error') return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  },
};
