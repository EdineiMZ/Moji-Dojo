import { haptics } from '@/platform/haptics';
import { isHapticsOn } from './feedbackPrefs';

/** Vibração leve de acerto/erro. Respeita o interruptor de Ajustes; falhas (sem vibrador) são ignoradas. */
const safe = (run: () => Promise<void>): void => {
  if (!isHapticsOn()) return;
  run().catch(() => undefined);
};

export const hapticSuccess = (): void => safe(() => haptics.pulse('success'));
export const hapticError = (): void => safe(() => haptics.pulse('error'));
export const hapticLight = (): void => safe(() => haptics.pulse('light'));
