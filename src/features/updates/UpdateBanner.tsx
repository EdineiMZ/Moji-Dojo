import { useEffect } from 'react';
import { View } from 'react-native';
import { AppText, Button, Card } from '@/components';
import { openLink } from '@/platform/links';
import { useSettingsStore } from '@/store';
import { spacing } from '@/theme';
import { desktopUpdater } from '@/platform/updater';
import { installDesktopUpdate, installedVersion, runUpdateCheck, useUpdateStore } from './updateStore';

/** Aviso no Início quando há versão nova no GitHub. Consulta uma vez por dia, em silêncio; "Depois" esconde essa versão. */
export function UpdateBanner() {
  const release = useUpdateStore((s) => s.release);
  const installing = useUpdateStore((s) => s.installing);
  const progress = useUpdateStore((s) => s.progress);
  const installError = useUpdateStore((s) => s.installError);
  const dismissed = useSettingsStore((s) => s.updates.dismissed);
  const setUpdates = useSettingsStore((s) => s.setUpdates);

  useEffect(() => {
    void runUpdateCheck();
  }, []);

  if (!release || release.version === dismissed) return null;
  return (
    <Card>
      <AppText variant="title">Versão nova: {release.version}</AppText>
      <AppText color="muted">
        {desktopUpdater
          ? `Você usa a ${installedVersion()}. O Moji Dojo baixa e instala a nova versão e abre de novo sozinho: o seu progresso fica como está.`
          : `Você usa a ${installedVersion()}. Baixe o APK e instale por cima: o seu progresso fica como está.`}
      </AppText>
      {installError ? <AppText color="bad">{installError}</AppText> : null}
      <View style={{ gap: spacing.sm }}>
        {desktopUpdater ? (
          <Button
            label={installing ? (progress === null ? 'Baixando…' : `Baixando… ${Math.round(progress * 100)}%`) : 'Baixar e instalar agora'}
            disabled={installing}
            onPress={() => void installDesktopUpdate()}
          />
        ) : (
          <Button label="Baixar atualização" onPress={() => openLink(release.apkUrl ?? release.pageUrl)} />
        )}
        <Button label="Ver novidades" variant="soft" onPress={() => openLink(release.pageUrl)} />
        <Button label="Depois" variant="ghost" onPress={() => setUpdates({ dismissed: release.version })} />
      </View>
    </Card>
  );
}
