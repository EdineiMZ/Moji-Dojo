import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  AppText,
  Button,
  Card,
  Mascot,
  ProgressBar,
  ReduceMotion,
  SPRING,
  SwapView,
  useMotionEnabled,
  type MascotMood,
} from '@/components';
import { ShortcutHint } from '@/components/desktop/ShortcutHint';
import { QUIZ_HINTS, WRITE_HINTS } from '@/components/desktop/shortcutList';
import { AiExplain } from '@/features/ai/AiParts';
import { useShortcuts } from '@/hooks/useShortcuts';
import { pronunciationText } from '@/features/catalog';
import { speakJapanese } from '@/features/speech/voiceStore';
import { guessDrawn, writeVerdict, type WriteAction } from '@/features/writing/assist';
import { makeAttempt } from '@/features/review/attempts';
import { writePassScore } from '@/features/writing/score';
import { useProgressStore, useSettingsStore } from '@/store';
import { SPEECH_RATES } from '@/store/settingsStore';
import { feedbackCorrect, feedbackWrong } from '@/lib/feedback';
import { radii, spacing, useTheme } from '@/theme';
import { autoAdvanceMs, buildFeedback, type Feedback } from './explain';
import { OptionButton, type OptionState } from './OptionButton';
import {
  advance,
  answerQuestion,
  isFinished,
  isStudyItem,
  quizResult,
  resolveQuestion,
  shownChar,
  startQuiz,
  type AnswerOutcome,
  type Question,
  type QuizResult,
  type QuizState,
} from './quiz';
import { BuildWordQuestion } from './BuildWordQuestion';
import { MnemonicNote } from './MnemonicNote';
import { TypeWordQuestion } from './TypeWordQuestion';
import { findWord } from '@/content';
import { vocabWordOf, wordMnemonicFallback } from '@/features/vocab/kanjiWords';
import { typedMatches } from '@/features/vocab/variants';
import { WriteQuestion, type WriteResult } from './WriteQuestion';

/** Tamanho do texto do enunciado: caractere ou sílaba grande; palavra de vocabulário, menor para caber em uma linha. */
/** A historinha pronta da palavra (pelos kanji dela), no formato das props do MnemonicNote. */
function wordFallbackProps(item: { script: string; char: string }): { fallback?: string } {
  const word = vocabWordOf(item);
  const fallback = word ? wordMnemonicFallback(word) : undefined;
  return fallback ? { fallback } : {};
}

function promptGlyphStyle(text: string): { fontSize: number; lineHeight: number } {
  const length = [...text].length;
  const size = length <= 2 ? 96 : length <= 4 ? 64 : length <= 6 ? 48 : 36;
  return { fontSize: size, lineHeight: Math.round(size * 1.17) };
}

/** Depois de acertar um desenho há mais o que olhar (o modelo e os traços), então espera mais. */
const WRITE_ADVANCE_MS = 2200;

interface QuizViewProps {
  questions: readonly Question[];
  title: string;
  /**
   * Chamado a cada resposta; `firstTry` é falso nas perguntas repetidas depois de um erro.
   * `hinted`: acertou um desenho com a dica (conta como acerto, mas o SRS não avança a caixa).
   */
  onAnswer?: (question: Question, correct: boolean, firstTry: boolean, hinted?: boolean) => void;
  onDone: (result: QuizResult) => void;
  /** Avisa quando o dedo começa/termina um traço, para a tela travar a rolagem. */
  onDrawingChange?: (drawing: boolean) => void;
}

interface Answered {
  /** Alternativa escolhida; vazio nas perguntas de desenho. */
  chosen: string;
  correct: boolean;
  feedback: Feedback;
  /** Como o desenho terminou (só nas perguntas write). */
  write?: WriteResult;
}

/**
 * Quiz com dois tipos de pergunta: alternativas (k2r, r2k) e desenho (write).
 * Acerto avança sozinho; erro mostra a resposta, a dica de memorização e espera o toque
 * em "Continuar". Perguntas erradas voltam mais tarde (ver quiz.ts).
 */
export function QuizView({ questions, title, onAnswer, onDone, onDrawingChange }: QuizViewProps) {
  const { colors } = useTheme();
  const motion = useMotionEnabled();
  const [quiz, setQuiz] = useState<QuizState>(() => startQuiz(questions));
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [mood, setMood] = useState<MascotMood>('neutral');
  /** Muda a cada pergunta mostrada: reinicia o quadro de desenho, mesmo na repetição do mesmo item. */
  const [step, setStep] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speed = useSettingsStore((s) => s.speechSpeed);
  const shake = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  // Pergunta de áudio: toca o som assim que ela aparece (e de novo a cada repetição).
  useEffect(() => {
    const q = quiz.current;
    if (q?.direction === 'audio') speakJapanese(pronunciationText(q.item), SPEECH_RATES[speed]);
    // Só quando a pergunta muda (step): mudar a velocidade no meio não deve tocar de novo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const cardMotion = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value }, { scale: pop.value }],
  }));

  const current = quiz.current;
  if (!current) return null;
  const isWrite = current.direction === 'write';
  const isAudio = current.direction === 'audio';

  const proceed = (state: QuizState) => {
    const next = advance(state);
    setAnswered(null);
    setMood('neutral');
    if (isFinished(next)) {
      onDone(quizResult(next));
    } else {
      setStep((s) => s + 1);
      setQuiz(next);
    }
  };

  /** Parte comum a qualquer resposta: estado, feedback, vibração, animação e avanço automático. */
  const settle = (outcome: AnswerOutcome, chosen: string, write?: WriteResult, hinted = false, need?: number) => {
    setQuiz(outcome.state);
    setAnswered({ chosen, correct: outcome.correct, feedback: buildFeedback(current.item, outcome.correct, chosen), ...(write ? { write } : {}) });
    setMood(outcome.correct ? 'happy' : 'sad');
    onAnswer?.(current, outcome.correct, outcome.firstTry, hinted);
    // Registro de tentativas: o tipo de exercício e, no desenho, a nota (só para caracteres, não para palavras montadas ou digitadas).
    if (isStudyItem(current.item) && !current.mode) {
      useProgressStore.getState().recordAttempt(
        makeAttempt({
          char: current.item.char,
          direction: current.direction,
          ok: outcome.correct,
          retry: current.retry,
          ...(write?.kind === 'scored' ? { score: write.score.pct, ...(need !== undefined ? { need } : {}) } : {}),
          hinted,
          gaveUp: write?.kind === 'gaveUp',
        }),
      );
    }

    if (outcome.correct) {
      feedbackCorrect();
      if (motion) pop.set(withSequence(withSpring(1.025, SPRING), withSpring(1, SPRING)));
      // No ouvido o usuário pode querer ouvir de novo antes de seguir: só avança no toque.
      if (!isAudio) {
        timer.current = setTimeout(() => proceed(outcome.state), isWrite ? WRITE_ADVANCE_MS : autoAdvanceMs(current.item));
      }
    } else {
      feedbackWrong();
      if (motion) {
        shake.set(
          withSequence(
            withTiming(-5, { duration: 80 }),
            withTiming(5, { duration: 100 }),
            withTiming(-3, { duration: 100 }),
            withTiming(0, { duration: 80 }),
          ),
        );
      }
    }
  };

  const pick = (char: string) => {
    if (answered) return;
    // O que foi trocado pelo quê alimenta o treino de pares confusos (kana trocado por outro kana).
    if (char !== current.item.char && isStudyItem(current.item)) useProgressStore.getState().recordConfusion(current.item.char, char);
    settle(answerQuestion(quiz, char), char);
  };

  /**
   * Desenho conferido (a nota decide; ordem e direção dos traços são só feedback) ou "Não lembro"
   * (sempre erro, igual a errar o desenho: volta para a caixa 1 e a pergunta reaparece).
   */
  const submitWriting = (action: WriteAction) => {
    if (answered) return;
    const need = writePassScore(useProgressStore.getState().srs[current.item.char]?.b);
    const { correct, hinted } = writeVerdict(action, need);
    // Errou o desenho: se ele lembra mais outro kana, anota a troca (alimenta o treino de pares confusos).
    if (action.kind === 'check' && !correct && action.drawing && isStudyItem(current.item)) {
      const guess = guessDrawn(current.item.char, action.drawing, action.score.pct, need);
      if (guess) useProgressStore.getState().recordConfusion(current.item.char, guess);
    }
    const write: WriteResult = action.kind === 'giveUp' ? { kind: 'gaveUp' } : { kind: 'scored', score: action.score, correct };
    settle(resolveQuestion(quiz, correct), '', write, hinted, need);
  };

  /**
   * Palavra montada com peças ou digitada: confere com a palavra do cartão. Errar é como errar uma alternativa (a pergunta volta
   * mais adiante e o cartão vai para a caixa 1); "Não sei" (texto vazio) conta como erro e mostra a resposta.
   */
  const submitWord = (text: string) => {
    if (answered) return;
    const word = findWord(current.item.char);
    const correct = word !== undefined && text !== '' && typedMatches(word, text);
    settle(resolveQuestion(quiz, correct), text);
  };

  const toChar = current.direction === 'r2k' || isAudio;
  const stateOf = (char: string): OptionState => {
    if (!answered) return 'idle';
    if (char === current.item.char) return 'right';
    return char === answered.chosen ? 'wrong' : 'dim';
  };
  const hasOptions = !current.mode && !(isWrite && isStudyItem(current.item));
  const listen = () => {
    if (current.mode) return;
    // Ouvir o som: no ouvido e no desenho sempre; nas escolhas, quando o enunciado mostra o caractere.
    if (isAudio || isWrite || !toChar) speakJapanese(pronunciationText(current.item), SPEECH_RATES[speed]);
  };
  const next = () => {
    if (!answered) return;
    // Depois de responder: Enter vai para a próxima, sem esperar o avanço automático.
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    proceed(quiz);
  };

  return (
    <View style={styles.root}>
      <QuizShortcuts
        pick={(index) => {
          const option = current.options[index];
          if (hasOptions && !answered && option) pick(option.char);
        }}
        listen={listen}
        next={next}
      />
      <View style={styles.top}>
        <View style={styles.flex}>
          <AppText variant="caption" color="muted">
            {title}
            {current.retry ? ' · repetindo uma que você errou' : ''}
          </AppText>
          <ProgressBar value={quiz.total ? quiz.done / quiz.total : 0} style={styles.bar} />
          <AppText variant="caption" color="muted">
            {quiz.done} de {quiz.total}
          </AppText>
        </View>
        <Mascot mood={mood} size={84} />
      </View>

      <SwapView viewKey={step} kind="slide" style={styles.root}>
        {current.mode === 'build' && current.tiles ? (
          <Animated.View style={cardMotion}>
            <BuildWordQuestion key={step} meaning={current.item.label} tiles={current.tiles} locked={answered !== null} onSubmit={submitWord} />
          </Animated.View>
        ) : current.mode === 'type' ? (
          <Animated.View style={cardMotion}>
            <TypeWordQuestion key={step} meaning={current.item.label} locked={answered !== null} onSubmit={submitWord} />
          </Animated.View>
        ) : isWrite && isStudyItem(current.item) ? (
          <Animated.View style={cardMotion}>
            <WriteQuestion
              key={step}
              item={current.item}
              result={answered?.write ?? null}
              onAction={submitWriting}
              onDrawingChange={onDrawingChange}
            />
          </Animated.View>
        ) : (
          <>
            <Animated.View style={cardMotion}>
              <Card
                style={[
                  styles.prompt,
                  answered && { borderColor: answered.correct ? colors.ok : colors.bad, borderWidth: 2 },
                ]}
              >
                {isAudio ? (
                  <Button
                    label="🔊 Ouvir de novo"
                    onPress={() => speakJapanese(pronunciationText(current.item), SPEECH_RATES[speed])}
                  />
                ) : toChar ? (
                  <AppText variant="headline" center>
                    {current.item.label}
                  </AppText>
                ) : (
                  <>
                    <AppText variant="glyph" center style={promptGlyphStyle(current.item.char)}>
                      {shownChar(current.item)}
                    </AppText>
                    {current.item.script === 'pair' && current.item.reading ? (
                      <WordHelp
                        key={step}
                        reading={pronunciationText(current.item)}
                        romaji={current.item.romaji}
                        rate={SPEECH_RATES[speed]}
                      />
                    ) : null}
                  </>
                )}
              </Card>
            </Animated.View>

            <View style={styles.options}>
              {current.options.map((opt, i) => (
                <OptionButton
                  key={`${current.item.char}-${opt.char}`}
                  index={i}
                  label={toChar ? shownChar(opt) : opt.label}
                  glyph={toChar && [...opt.char].length <= 8}
                  state={stateOf(opt.char)}
                  onPress={() => pick(opt.char)}
                />
              ))}
            </View>
          </>
        )}
      </SwapView>

      {answered ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          entering={FadeInDown.duration(240).reduceMotion(ReduceMotion.System)}
          style={[styles.feedback, { backgroundColor: answered.correct ? colors.okSoft : colors.badSoft }]}
        >
          <AppText color={answered.correct ? 'ok' : 'bad'}>{answered.feedback.text}</AppText>
          {answered.feedback.why ? <AppText>O que mudou: {answered.feedback.why}</AppText> : null}
          {!answered.correct && isStudyItem(current.item) ? (
            <MnemonicNote char={current.item.char} {...(answered.feedback.hint ? { fallback: answered.feedback.hint } : {})} />
          ) : !answered.correct && vocabWordOf(current.item) ? (
            <MnemonicNote char={current.item.char} kind="word" {...wordFallbackProps(current.item)} />
          ) : answered.feedback.hint ? (
            <AppText variant="caption" color="muted">
              Para lembrar: {answered.feedback.hint}
            </AppText>
          ) : null}
          {!answered.correct && !isWrite ? (
            <AiExplain context={`Exercício de japonês para brasileiros. Apareceu "${current.item.char}". ${answered.feedback.text}. A pessoa escolheu "${answered.chosen}" e errou.`} />
          ) : null}
        </Animated.View>
      ) : null}

      {answered && (!answered.correct || isWrite || isAudio) ? <Button label="Continuar" onPress={() => proceed(quiz)} /> : null}
      {!current.mode ? <ShortcutHint items={isWrite ? WRITE_HINTS : QUIZ_HINTS} /> : null}
    </View>
  );
}


/** Atalhos do teclado do quiz (computador): 1 a 4 escolhem, Espaço ouve, Enter continua. Não desenha nada. */
function QuizShortcuts({ pick, listen, next }: { pick: (index: number) => void; listen: () => void; next: () => void }) {
  useShortcuts([
    ...[0, 1, 2, 3].map((i) => ({ keys: String(i + 1), handler: () => pick(i) })),
    { keys: ' ', handler: listen },
    { keys: 'enter', handler: next },
  ]);
  return null;
}

/** Ajuda de uma palavra: ouvir como se fala e, se quiser, ver o romaji antes de responder. */
function WordHelp({ reading, romaji, rate }: { reading: string; romaji: string | undefined; rate: number }) {
  const [shown, setShown] = useState(false);
  return (
    <View style={styles.help}>
      <View style={styles.helpRow}>
        <Button label="🔊 Ouvir" variant="soft" onPress={() => speakJapanese(reading, rate)} />
        {romaji && !shown ? <Button label="Ver romaji" variant="soft" onPress={() => setShown(true)} /> : null}
      </View>
      {romaji && shown ? (
        <AppText variant="headline" center>
          {romaji}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  help: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.sm },
  helpRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
  root: { gap: spacing.lg },
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  bar: { marginVertical: spacing.xs },
  prompt: { alignItems: 'center', justifyContent: 'center', minHeight: 150 },
  options: { gap: spacing.sm },
  feedback: { borderRadius: radii.md, padding: spacing.md, gap: spacing.xs },
});
