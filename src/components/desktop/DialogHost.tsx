import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useDialogStore } from '@/platform/dialogStore';
import { radii, spacing, useTheme } from '@/theme';
import { AppText } from '../AppText';
import { Button } from '../Button';

/** Mostra os diálogos pedidos por `showAlert` no computador. Esc fecha (como "cancelar"). Não aparece no dispositivo (a fila fica sempre vazia). */
export function DialogHost() {
  const { colors } = useTheme();
  const dialog = useDialogStore((s) => s.queue[0]);
  const close = useDialogStore((s) => s.close);

  useEffect(() => {
    if (!dialog || typeof document === 'undefined') return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close(null);
    };
    // Na fase de captura, para o Esc fechar o diálogo antes de qualquer atalho de tela.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [dialog, close]);

  if (!dialog) return null;
  return (
    <View style={styles.overlay} role="alertdialog" aria-modal accessibilityLabel={dialog.title}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => close(null)} accessibilityLabel="Fechar" />
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <AppText variant="title">{dialog.title}</AppText>
        {dialog.message ? <AppText color="muted">{dialog.message}</AppText> : null}
        <View style={styles.actions}>
          {dialog.buttons.map((button, index) => (
            <Button
              key={`${button.text}-${index}`}
              label={button.text}
              variant={button.style === 'cancel' ? 'ghost' : 'primary'}
              silent
              onPress={() => close(index)}
              style={styles.action}
            />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,8,30,0.55)', padding: spacing.lg },
  card: { width: '100%', maxWidth: 440, borderRadius: radii.lg, borderWidth: 1, padding: spacing.xl, gap: spacing.md },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'flex-end', paddingTop: spacing.sm },
  action: { minWidth: 120 },
});
