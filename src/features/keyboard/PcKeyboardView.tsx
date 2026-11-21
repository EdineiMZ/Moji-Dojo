import { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { AppText, Bold, Button, Card } from '@/components';
import { KeyCap } from '@/components/desktop/ShortcutHint';
import { feedbackCorrect, feedbackWrong } from '@/lib/feedback';
import { fonts, fontSizes, radii, spacing, useTheme } from '@/theme';
import { matchesExercise, PC_EXERCISES, PC_SETUP_STEPS, PC_SHORTCUTS, PC_UNCONFIRMED } from './pcGuide';

/** Teclado do PC: como ligar o IME japonês da Microsoft, os atalhos e exercícios para digitar com o teclado de verdade. */
export function PcKeyboardView() {
  const { colors } = useTheme();
  const [index, setIndex] = useState(0);
  const [text, setText] = useState('');
  const [result, setResult] = useState<'ok' | 'wrong' | null>(null);
  const inputRef = useRef<TextInput>(null);
  const exercise = PC_EXERCISES[index] ?? PC_EXERCISES[0];

  if (!exercise) return null;

  const check = () => {
    const ok = matchesExercise(text, exercise.expected);
    setResult(ok ? 'ok' : 'wrong');
    if (ok) feedbackCorrect();
    else feedbackWrong();
  };

  const go = (to: number) => {
    setIndex((to + PC_EXERCISES.length) % PC_EXERCISES.length);
    setText('');
    setResult(null);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  return (
    <View style={styles.root}>
      <Card enterIndex={0}>
        <AppText variant="caption" color="muted">
          TECLADO DO COMPUTADOR (IME JAPONÊS DA MICROSOFT)
        </AppText>
        <AppText>
          No computador você digita japonês com as <Bold>letras do teclado</Bold>: o IME troca o som pelo kana e, com o Espaço, pelo
          kanji. Os passos abaixo seguem a documentação da Microsoft.
        </AppText>
        {PC_SETUP_STEPS.map((step) => (
          <View key={step.title} style={styles.step}>
            <AppText variant="title">{step.title}</AppText>
            {step.lines.map((line) => (
              <AppText key={line}>• {line}</AppText>
            ))}
          </View>
        ))}
      </Card>

      <Card enterIndex={1}>
        <AppText variant="title">Atalhos do IME</AppText>
        {PC_SHORTCUTS.map((item) => (
          <View key={item.keys} style={styles.row}>
            <View style={styles.keys}>
              {item.keys.split(' ').map((part, i) => (part === 'a' ? <AppText key={i} color="muted">a</AppText> : <KeyCap key={i}>{part}</KeyCap>))}
            </View>
            <AppText style={styles.label}>{item.label}</AppText>
          </View>
        ))}
      </Card>

      <Card enterIndex={2}>
        <AppText variant="title">Treine com o seu teclado</AppText>
        <AppText color="muted">Ative o japonês (Alt + `), digite no campo abaixo e confira. Exercício {index + 1} de {PC_EXERCISES.length}.</AppText>
        <AppText variant="caption" color="muted">
          DIGITE
        </AppText>
        <AppText style={{ fontFamily: fonts.bold, fontSize: fontSizes.title }}>{exercise.romaji}</AppText>
        <AppText variant="caption" color="muted">
          Para aparecer: <Bold>{exercise.expected}</Bold>. {exercise.how}
        </AppText>
        <TextInput
          ref={inputRef}
          value={text}
          onChangeText={(t) => {
            setText(t);
            setResult(null);
          }}
          onSubmitEditing={check}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          accessibilityLabel="Campo para digitar em japonês"
          placeholder="Digite aqui"
          placeholderTextColor={colors.muted}
          style={[styles.input, { color: colors.ink, backgroundColor: colors.background, borderColor: result === 'wrong' ? colors.bad : result === 'ok' ? colors.ok : colors.field }]}
        />
        {result === 'ok' ? <AppText color="ok">Isso mesmo! {exercise.expected}</AppText> : null}
        {result === 'wrong' ? <AppText color="bad">Ainda não. Apareceu “{text.trim() || '(nada)'}”; o esperado é {exercise.expected}. Confira se o japonês está ligado (Alt + `).</AppText> : null}
        <View style={styles.actions}>
          <Button label="Conferir" onPress={check} disabled={text.trim().length === 0} />
          <Button label="Próximo" variant="soft" onPress={() => go(index + 1)} />
          <Button label="Anterior" variant="ghost" onPress={() => go(index - 1)} />
        </View>
      </Card>

      <Card tone="lilac" enterIndex={3}>
        <AppText variant="title">O que não consegui confirmar</AppText>
        <AppText variant="caption" color="muted">
          A Microsoft não descreve estes pontos nas páginas que li. Não trate como regra: teste no seu teclado.
        </AppText>
        {PC_UNCONFIRMED.map((line) => (
          <AppText key={line} variant="caption">
            • {line}
          </AppText>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.lg },
  step: { gap: spacing.xs, paddingTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  keys: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 150, flexWrap: 'wrap' },
  label: { flex: 1 },
  input: { borderWidth: 1.5, borderRadius: radii.md, padding: spacing.md, fontFamily: fonts.regular, fontSize: fontSizes.title },
  actions: { gap: spacing.sm },
});
