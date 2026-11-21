import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText, BackLink, Card, Screen } from '@/components';
import { KeyCap } from '@/components/desktop/ShortcutHint';
import { SHORTCUT_GROUPS } from '@/components/desktop/shortcutList';
import { spacing } from '@/theme';

/** Palavras que ligam teclas na descrição ("Ctrl+1 … Ctrl+5", "→ ou Enter"): não são teclas. */
const CONNECTORS = new Set(['…', 'ou']);

/** Ajuda dos atalhos de teclado do computador (F1). */
export default function ShortcutsScreen() {
  const router = useRouter();
  return (
    <Screen>
      <BackLink label="← Voltar" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      <AppText variant="headline">Atalhos de teclado</AppText>
      <AppText color="muted">Tudo no Moji Dojo também funciona com o mouse. Os atalhos só deixam o estudo mais rápido.</AppText>
      {SHORTCUT_GROUPS.map((group, index) => (
        <Card key={group.title} enterIndex={index}>
          <AppText variant="title">{group.title}</AppText>
          {group.items.map((item) => (
            <View key={`${group.title}-${item.keys}`} style={styles.row}>
              <View style={styles.keys}>
                {item.keys.split(' ').map((part, i) =>
                  CONNECTORS.has(part) ? (
                    <AppText key={i} color="muted">
                      {part}
                    </AppText>
                  ) : (
                    <KeyCap key={i}>{part}</KeyCap>
                  ),
                )}
              </View>
              <AppText style={styles.label}>{item.label}</AppText>
            </View>
          ))}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  keys: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 190, flexWrap: 'wrap' },
  label: { flex: 1 },
});
