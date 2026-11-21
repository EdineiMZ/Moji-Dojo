import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '@/theme';
import { COLUMNS_MIN_WIDTH, useDesktopLayout } from '@/theme/desktop';

interface ColumnsProps {
  /** Coluna da esquerda (a principal). Em janela estreita vem primeiro, em cima da outra. */
  left: ReactNode;
  right: ReactNode;
}

/**
 * Duas colunas em janela larga (computador); em janela estreita e no celular as duas empilham, a da esquerda primeiro, como era antes.
 * O conteúdo de cada coluna continua sendo uma pilha de cartões, então a ordem de leitura se mantém.
 */
export function Columns({ left, right }: ColumnsProps) {
  const { desktop, width } = useDesktopLayout();
  const two = desktop && width >= COLUMNS_MIN_WIDTH;
  return (
    <View style={two ? styles.row : styles.stack}>
      <View style={two ? styles.column : styles.stack}>{left}</View>
      <View style={two ? styles.column : styles.stack}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  column: { flex: 1, gap: spacing.lg, minWidth: 0 },
  stack: { gap: spacing.lg },
});
