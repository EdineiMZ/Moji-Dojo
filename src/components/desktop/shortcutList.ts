/** Os atalhos do app no computador, agrupados, para a tela de ajuda (F1) e as dicas discretas. */
export interface ShortcutInfo {
  keys: string;
  label: string;
}

export interface ShortcutGroup {
  title: string;
  items: readonly ShortcutInfo[];
}

export const SHORTCUT_GROUPS: readonly ShortcutGroup[] = [
  {
    title: 'Em qualquer tela',
    items: [
      { keys: 'Ctrl+1 … Ctrl+5', label: 'Ir para Início, Trilha, Ouvir, Frases ou Teclado' },
      { keys: 'Ctrl+,', label: 'Abrir os Ajustes' },
      { keys: 'F1', label: 'Mostrar esta ajuda' },
      { keys: 'Esc', label: 'Voltar (ou fechar um aviso)' },
      { keys: 'Alt+←', label: 'Voltar' },
    ],
  },
  {
    title: 'Nos exercícios de escolha',
    items: [
      { keys: '1 … 4', label: 'Escolher a alternativa' },
      { keys: 'Espaço', label: 'Ouvir o som' },
      { keys: 'Enter', label: 'Continuar, depois de responder' },
    ],
  },
  {
    title: 'No desenho',
    items: [
      { keys: 'Enter', label: 'Conferir o desenho' },
      { keys: 'Ctrl+Z', label: 'Desfazer o último traço' },
      { keys: 'Ctrl+Backspace', label: 'Limpar tudo' },
      { keys: 'Espaço', label: 'Ouvir o som' },
    ],
  },
  {
    title: 'Nas lições',
    items: [
      { keys: '→ ou Enter', label: 'Próximo passo, quando o botão de continuar estiver à vista' },
      { keys: 'Espaço', label: 'Ouvir o som do caractere' },
    ],
  },
];

/** Dicas curtas mostradas no rodapé de cada tipo de exercício. */
export const QUIZ_HINTS: readonly ShortcutInfo[] = [
  { keys: '1–4', label: 'escolher' },
  { keys: 'Espaço', label: 'ouvir' },
  { keys: 'Enter', label: 'continuar' },
  { keys: 'Esc', label: 'sair' },
];

export const WRITE_HINTS: readonly ShortcutInfo[] = [
  { keys: 'Enter', label: 'conferir' },
  { keys: 'Ctrl+Z', label: 'desfazer' },
  { keys: 'Espaço', label: 'ouvir' },
  { keys: 'Esc', label: 'sair' },
];
