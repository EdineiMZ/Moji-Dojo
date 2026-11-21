import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useGlobalShortcuts } from '@/hooks/useShortcuts';
import { isImmersiveRoute, useDesktopLayout } from '@/theme/desktop';
import { MAIN_NAV } from './navItems';
import { Sidebar } from './Sidebar';

/**
 * Moldura do computador: barra lateral à esquerda e o app à direita. A árvore tem sempre a mesma forma (a barra é só
 * o primeiro filho, às vezes vazio), senão a navegação seria recriada ao entrar numa lição.
 * Também registra os atalhos globais: Ctrl+1 a 5 (áreas), Ctrl+, (ajustes), F1 (ajuda), Esc e Alt+← (voltar).
 */
export function DesktopShell({ children }: { children: ReactNode }) {
  const { sidebar } = useDesktopLayout();
  const pathname = usePathname();
  const router = useRouter();
  const showSidebar = sidebar && !isImmersiveRoute(pathname);

  const back = () => {
    if (router.canGoBack()) router.back();
  };
  useGlobalShortcuts([
    ...MAIN_NAV.map((item, i) => ({ keys: String(i + 1), ctrl: true, allowInField: true, handler: () => router.navigate(item.href) })),
    { keys: ',', ctrl: true, allowInField: true, handler: () => router.navigate('/settings') },
    { keys: 'f1', allowInField: true, handler: () => router.navigate('/shortcuts') },
    { keys: 'escape', handler: back },
    { keys: 'arrowleft', alt: true, allowInField: true, handler: back },
  ]);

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
