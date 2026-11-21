import { useState } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { feedbackTap } from '@/lib/feedback';
import { fonts, fontSizes, radii, spacing, useTheme } from '@/theme';
import { pointer } from '@/theme/desktop';
import { SPRING, useMotionEnabled } from './motion';
import { AppText } from './AppText';
import { Icon, splitIconLabel } from './Icon';

/** O que o leitor de tela fala: sem o emoji do começo ("🔊 Ouvir" vira "Ouvir"; só "🔊" vira "Ouvir"). */
export const spokenLabel = (label: string): string => {
  const text = label.replace(/^[\p{Extended_Pictographic}️\s]+/u, '').trim();
  return text || (label.includes('🔊') ? 'Ouvir' : label);
};

export type ButtonVariant = 'primary' | 'soft' | 'ghost';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Sem som nem vibração de toque: para botões cujo resultado já tem o próprio feedback (acerto/erro). */
  silent?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Botão que "afunda" de leve ao tocar (mola) e faz um toquinho de som e vibração. Com "reduzir movimento", só escurece levemente. */
export function Button({ label, onPress, variant = 'primary', disabled = false, silent = false, style }: ButtonProps) {
  const { colors } = useTheme();
  const motion = useMotionEnabled();
  const pressed = useSharedValue(0);
  // Mouse (computador): realce ao passar por cima. No celular o estado nunca muda.
  const [hover, setHover] = useState(false);
  // Emoji no começo do rótulo ("🔊 Ouvir") vira um ícone de traço da cor do botão.
  const { icon, text } = splitIconLabel(label);

  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.03 * pressed.value }, { translateY: 1.5 * pressed.value }],
    opacity: motion ? 1 : 1 - 0.15 * pressed.value,
  }));

  // O Pressable é quem entra na fileira ou na coluna: flex, largura e alinhamento têm de ir nele, senão botões lado a lado
  // não dividem a largura e estouram a tela.
  const { flex, flexGrow, flexShrink, flexBasis, alignSelf, width, minWidth, maxWidth, ...visual } = StyleSheet.flatten(style) ?? {};
  const layout: ViewStyle = { flex, flexGrow, flexShrink, flexBasis, alignSelf, width, minWidth, maxWidth };

  const palette = {
    primary: { bg: colors.primary, hover: colors.primaryText, fg: colors.onPrimary, border: 'transparent' },
    soft: { bg: colors.lilacSoft, hover: colors.primarySoft, fg: colors.ink, border: 'transparent' },
    // O texto do ghost usa a cor principal do texto (não a apagada): "Deixar recomeçar" e "Agora não" ficavam fracos sobre os cartões coloridos.
    ghost: { bg: 'transparent', hover: colors.lilacSoft, fg: colors.ink, border: colors.muted },
  }[variant];

  const setPressed = (to: 0 | 1) => {
    pressed.value = motion ? withSpring(to, SPRING) : to;
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenLabel(label)}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        if (!silent) feedbackTap();
        onPress?.();
      }}
      onPressIn={() => setPressed(1)}
      onPressOut={() => setPressed(0)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[layout, !disabled && pointer]}
    >
      <Animated.View
        style={[
          styles.button,
          { backgroundColor: hover && !disabled ? palette.hover : palette.bg, borderColor: palette.border, opacity: disabled ? 0.45 : 1 },
          animated,
          visual,
        ]}
      >
        {icon ? <Icon name={icon} size={fontSizes.body + 4} color={palette.fg} /> : null}
        {text ? (
          <AppText center style={{ fontFamily: fonts.bold, fontSize: fontSizes.body, color: palette.fg }}>
            {text}
          </AppText>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
