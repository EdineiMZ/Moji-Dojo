import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import { isImmersiveRoute, useDesktopLayout } from '@/theme/desktop';
import { Sidebar } from './Sidebar';

/**
 * Moldura do computador: barra lateral à esquerda e o app à direita. A árvore tem sempre a mesma forma (a barra é só
 * o primeiro filho, às vezes vazio), senão a navegação seria recriada ao entrar numa lição.
 */
export function DesktopShell({ children }: { children: ReactNode }) {
  const { sidebar } = useDesktopLayout();
  const pathname = usePathname();
  const showSidebar = sidebar && !isImmersiveRoute(pathname);
  return (
    <View style={styles.root}>
      {showSidebar ? <Sidebar /> : null}
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  content: { flex: 1 },
});
