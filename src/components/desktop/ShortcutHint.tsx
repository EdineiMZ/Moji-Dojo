import { StyleSheet, View } from 'react-native';
import { radii, spacing, useTheme } from '@/theme';
import { isWebPlatform } from '@/theme/desktop';
import { AppText } from '../AppText';
import type { ShortcutInfo } from './shortcutList';

/** Tecla desenhada como um teclado. */
export function KeyCap({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.cap, { backgroundColor: colors.background, borderColor: colors.line }]}>
      <AppText variant="caption" style={styles.capText} accessible={false}>
        {children}
      </AppText>
    </View>
  );
}

/** Dica discreta dos atalhos no rodapé de uma tela. No celular não aparece. */
export function ShortcutHint({ items }: { items: readonly ShortcutInfo[] }) {
  if (!isWebPlatform) return null;
  return (
    <View style={styles.row} accessibilityLabel={`Atalhos: ${items.map((i) => `${i.keys} ${i.label}`).join(', ')}`}>
      {items.map((item) => (
        <View key={item.keys} style={styles.item}>
          <KeyCap>{item.keys}</KeyCap>
          <AppText variant="caption" color="muted" accessible={false}>
            {item.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, justifyContent: 'center', paddingVertical: spacing.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  cap: { borderWidth: 1, borderBottomWidth: 2, borderRadius: radii.md - 10, paddingHorizontal: 6, paddingVertical: 1 },
  capText: { lineHeight: 16 },
});
