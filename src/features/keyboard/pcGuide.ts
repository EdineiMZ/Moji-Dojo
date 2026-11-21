/**
 * Conteúdo da trilha "Teclado do PC" (IME japonês da Microsoft). Só entra aqui o que as páginas oficiais da Microsoft dizem
 * (support.microsoft.com "Microsoft Japanese IME" e learn.microsoft.com/globalization/input/japanese-ime). O que a Microsoft não diz
 * fica na lista de não confirmados, mostrada na tela, e não é ensinado como regra.
 */
export interface PcStep {
  title: string;
  lines: readonly string[];
}

export interface PcShortcut {
  keys: string;
  label: string;
}

export const PC_SETUP_STEPS: readonly PcStep[] = [
  {
    title: '1. Instalar o japonês',
    lines: [
      'Abra as Configurações do Windows (tecla Windows + I).',
      'Vá em Hora e idioma → Idioma e região → “Adicionar um idioma”.',
      'Escolha Japonês (日本語), avance e instale (deixe as opções de recursos marcadas).',
    ],
  },
  {
    title: '2. Ligar o IME japonês',
    lines: [
      'Troque de teclado com Windows + Espaço (ou clique no ícone do idioma perto do relógio) e escolha “Japonês, Microsoft IME”.',
      'Perto do relógio aparece um ícone “A” (entrada em letras). Clique nele para mudar para あ (hiragana).',
      'Alt + ` (a tecla de crase) liga e desliga a digitação em japonês.',
    ],
  },
  {
    title: '3. Digitar',
    lines: [
      'Digite o som com as letras do teclado: por exemplo, “haru” vira はる.',
      'Enquanto você digita, o IME mostra sugestões em tempo real.',
      'Espaço converte o que você digitou em kanji; um segundo Espaço abre a lista de candidatos.',
      'Enter confirma. Se você apertar Enter sem converter, o texto fica em hiragana.',
    ],
  },
];

export const PC_SHORTCUTS: readonly PcShortcut[] = [
  { keys: 'Alt + `', label: 'Liga e desliga a digitação em japonês' },
  { keys: 'Windows + Espaço', label: 'Troca entre os teclados instalados' },
  { keys: 'Espaço', label: 'Converte para kanji (de novo: abre a lista de candidatos)' },
  { keys: '↑ ↓', label: 'Escolhe o candidato anterior ou o próximo' },
  { keys: '1 a 9', label: 'Escolhe o candidato pelo número' },
  { keys: 'Tab', label: 'Leva o foco para a janela de candidatos' },
  { keys: 'Enter', label: 'Confirma (sem converter, mantém o hiragana)' },
  { keys: 'Esc', label: 'Fecha a janela de candidatos sem escolher' },
  { keys: 'F6', label: 'Converte o que foi digitado para hiragana' },
  { keys: 'F7', label: 'Converte para katakana (largura total)' },
  { keys: 'F8', label: 'Converte para katakana de meia largura' },
  { keys: 'F9', label: 'Converte para letras de largura total' },
  { keys: 'F10', label: 'Converte para letras de meia largura' },
];

/** O que a Microsoft não diz nas páginas lidas: não é ensinado como regra e a tela avisa. */
export const PC_UNCONFIRMED: readonly string[] = [
  'Como digitar ん, um っ pequeno (por exemplo kka → っか) e o prolongamento “ー” com letras: a Microsoft não descreve essas regras nas páginas lidas. Teste no seu teclado.',
  'Se Alt + Shift também troca de teclado: não está nas páginas lidas (Windows + Espaço está).',
  'Se Esc desfaz uma conversão já feita: só está confirmado que Esc fecha a janela de candidatos.',
  'Como o IME mostra o modo kana (teclas com sílabas) e a tecla 半角/全角 de teclados japoneses: o app só ensina a digitação por letras.',
];

/** Palavras do treino do teclado do PC: cada uma mostra como digitar com letras e o que o IME deve produzir. */
export interface PcExercise {
  /** O que digitar com letras. */
  romaji: string;
  /** O que deve aparecer depois de converter/confirmar. */
  expected: string;
  /** Como o IME chega lá. */
  how: string;
}

export const PC_EXERCISES: readonly PcExercise[] = [
  { romaji: 'a', expected: 'あ', how: 'Digite a e aperte Enter.' },
  { romaji: 'ka', expected: 'か', how: 'Digite ka e aperte Enter.' },
  { romaji: 'haru', expected: 'はる', how: 'Digite haru e aperte Enter: fica em hiragana.' },
  { romaji: 'haru', expected: '春', how: 'Digite haru, aperte Espaço e escolha 春 na lista; Enter confirma.' },
  { romaji: 'nihon', expected: '日本', how: 'Digite nihon, aperte Espaço e confirme com Enter.' },
  { romaji: 'sakura', expected: 'さくら', how: 'Digite sakura e aperte Enter.' },
  { romaji: 'sakura', expected: 'サクラ', how: 'Digite sakura, aperte F7 (katakana) e Enter.' },
  { romaji: 'arigatou', expected: 'ありがとう', how: 'Digite arigatou e aperte Enter.' },
  { romaji: 'konnichiha', expected: 'こんにちは', how: 'Digite o som e aperte Enter (teste como digitar o ん e o は do seu jeito).' },
];

/** O texto digitado confere com o esperado (sem espaços nas pontas)? */
export const matchesExercise = (typed: string, expected: string): boolean => typed.trim().normalize('NFC') === expected.normalize('NFC');
