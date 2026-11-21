import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Card } from '@/components';
import { desktopApp } from '@/platform/desktopApp';
import { useDesktopPrefs } from '@/platform/desktopPrefs';
import { spacing } from '@/theme';

/**
 * Só no app de Windows: o lembrete só aparece com o app rodando, então aqui a pessoa decide (opt-in, tudo desligado por padrão)
 * se o app abre junto com o Windows e se fica na bandeja quando a janela é fechada.
 */
export function DesktopOptionsCard() {
  const closeToTray = useDesktopPrefs((s) => s.closeToTray);
  const setCloseToTray = useDesktopPrefs((s) => s.setCloseToTray);
  const [autostart, setAutostart] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    void desktopApp.autostartEnabled().then(setAutostart).catch(() => setAutostart(false));
  }, []);

  if (!desktopApp.available) return null;

  const toggleAutostart = async () => {
    setNote(null);
    try {
      await desktopApp.setAutostart(!autostart);
      setAutostart(!autostart);
    } catch {
      setNote('Não consegui mudar essa opção no Windows.');
    }
  };

  const toggleTray = async () => {
    setNote(null);
    const next = !closeToTray;
    try {
      await desktopApp.setCloseToTray(next);
      setCloseToTray(next);
    } catch {
      setNote('Não consegui mudar essa opção no Windows.');
    }
  };

  return (
    <Card>
      <AppText variant="title">Para os lembretes chegarem</AppText>
      <AppText color="muted">
        No Windows, o lembrete só aparece enquanto o Moji Dojo está aberto. Se você quer receber os avisos sem deixar a janela à
        vista, ligue as duas opções abaixo (as duas começam desligadas).
      </AppText>
      <View style={styles.options}>
        <Button
          label={`${autostart ? '✓' : '○'} Abrir o Moji Dojo junto com o Windows`}
          variant={autostart ? 'soft' : 'ghost'}
          onPress={() => void toggleAutostart()}
        />
        <AppText variant="caption" color="muted">
          O app abre sozinho, já escondido na bandeja, quando você entra no Windows.
        </AppText>
        <Button
          label={`${closeToTray ? '✓' : '○'} Ao fechar a janela, ficar na bandeja`}
          variant={closeToTray ? 'soft' : 'ghost'}
          onPress={() => void toggleTray()}
        />
        <AppText variant="caption" color="muted">
          Fechar a janela só a esconde: o app continua perto do relógio, e os lembretes seguem funcionando. Para sair de verdade, use
          “Sair” no menu do ícone da bandeja.
        </AppText>
      </View>
      {note ? (
        <AppText color="bad" accessibilityLiveRegion="polite">
          {note}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  options: { gap: spacing.sm },
});
