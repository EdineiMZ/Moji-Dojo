import { useState } from 'react';
import { AppText, ChipRow, Screen, SwapView } from '@/components';
import { ChallengeView } from '@/features/keyboard/ChallengeView';
import { GuideView } from '@/features/keyboard/GuideView';
import { SpeedView } from '@/features/speed/SpeedView';
import { PcKeyboardView } from '@/features/keyboard/PcKeyboardView';
import { SimulatorView } from '@/features/keyboard/SimulatorView';
import { isWebPlatform } from '@/theme/desktop';

type KeyboardView = 'pc' | 'guide' | 'simulator' | 'challenge' | 'speed';

/** No computador a trilha do teclado físico vem primeiro; o simulador de flick segue disponível (com o mouse). */
const VIEWS = [
  ...(isWebPlatform ? [{ value: 'pc' as const, label: 'Teclado do PC' }] : []),
  { value: 'guide' as const, label: 'Guia' },
  { value: 'simulator' as const, label: 'Simulador' },
  { value: 'challenge' as const, label: 'Desafio' },
  { value: 'speed' as const, label: 'Velocidade' },
];

export default function KeyboardScreen() {
  const [view, setView] = useState<KeyboardView>(isWebPlatform ? 'pc' : 'guide');

  return (
    <Screen>
      <AppText variant="headline">Teclado</AppText>
      <ChipRow wrap options={VIEWS} value={view} onChange={setView} />
      <SwapView viewKey={view}>
        {view === 'pc' ? <PcKeyboardView /> : null}
        {view === 'guide' ? <GuideView onPractice={() => setView('simulator')} /> : null}
        {view === 'simulator' ? <SimulatorView /> : null}
        {view === 'challenge' ? <ChallengeView /> : null}
        {view === 'speed' ? <SpeedView /> : null}
      </SwapView>
    </Screen>
  );
}
