import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { fonts, radii, spacing, useTheme } from '@/theme';
import { pointer, SIDEBAR_WIDTH } from '@/theme/desktop';
import { AppText } from '../AppText';
import { Mascot } from '../mascot/Mascot';
import { EXTRA_NAV, isActive, MAIN_NAV, type NavItem } from './navItems';

function SidebarItem({ item, active, onPress }: { item: NavItem; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const [hover, setHover] = useState(false);
  const background = active ? colors.primarySoft : hover ? colors.lilacSoft : 'transparent';
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={item.title}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[styles.item, pointer, { backgroundColor: background }]}
    >
      <View style={[styles.glyphBox, { backgroundColor: active ? colors.primary : colors.surface, borderColor: colors.line }]}>
        <AppText accessible={false} style={{ fontFamily: fonts.bold, fontSize: 18, lineHeight: 22, color: active ? colors.onPrimary : colors.ink }}>
          {item.glyph}
        </AppText>
      </View>
      <AppText style={{ flex: 1, fontFamily: active ? fonts.bold : fonts.regular, color: active ? colors.primaryText : colors.ink }}>{item.title}</AppText>
      {item.shortcut ? (
        <AppText variant="caption" color="muted" accessible={false}>
          {item.shortcut}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** Barra lateral do computador: marca do app, as cinco áreas e, embaixo, Mochi e Ajustes. */
export function Sidebar() {
  const { colors } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const go = (item: NavItem) => {
    if (!isActive(item.href, pathname)) router.navigate(item.href);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surface, borderRightColor: colors.line }]} role="navigation">
      <View style={styles.brand}>
        <Mascot size={52} mood="happy" />
        <View>
          <AppText variant="title" style={{ lineHeight: 28 }}>
            Moji Dojo
          </AppText>
          <AppText variant="caption" color="muted">
            日本語を書こう
          </AppText>
        </View>
      </View>
      <View style={styles.group}>
        {MAIN_NAV.map((item) => (
          <SidebarItem key={item.href} item={item} active={isActive(item.href, pathname)} onPress={() => go(item)} />
        ))}
      </View>
      <View style={styles.spacer} />
      <View style={[styles.group, styles.footer, { borderTopColor: colors.line }]}>
        {EXTRA_NAV.map((item) => (
          <SidebarItem key={item.href} item={item} active={isActive(item.href, pathname)} onPress={() => go(item)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: SIDEBAR_WIDTH, borderRightWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.md, paddingVertical: spacing.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.sm, paddingBottom: spacing.xl },
  group: { gap: spacing.xs },
  spacer: { flex: 1 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, paddingHorizontal: spacing.sm, borderRadius: radii.md },
  glyphBox: { width: 34, height: 34, borderRadius: radii.md - 4, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
