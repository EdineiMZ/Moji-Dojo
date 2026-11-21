/** Um atalho de teclado. As teclas usam o `key` do navegador, em minúsculas ("1", "enter", " ", "escape", "z", "f1"). */
export interface Shortcut {
  keys: string | readonly string[];
  /** Ctrl (ou Cmd) pressionado? Padrão: não. */
  ctrl?: boolean;
  alt?: boolean;
  /** Shift: sem valor, não importa. */
  shift?: boolean;
  /** Vale mesmo com o foco num campo de texto (padrão: não, para não atrapalhar quem digita). */
  allowInField?: boolean;
  /** Desligado agora (ex.: a pergunta já foi respondida). */
  disabled?: boolean;
  handler: () => void;
}

/** O que usamos do KeyboardEvent (separado para testar sem navegador). */
export interface KeyInfo {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  /** A tecla veio de um campo de texto (input, textarea, select ou editável)? */
  inField: boolean;
}

export function matchesShortcut(event: KeyInfo, shortcut: Shortcut): boolean {
  if (shortcut.disabled) return false;
  if (event.inField && !shortcut.allowInField) return false;
  if ((event.ctrlKey || event.metaKey) !== (shortcut.ctrl ?? false)) return false;
  if (event.altKey !== (shortcut.alt ?? false)) return false;
  if (shortcut.shift !== undefined && event.shiftKey !== shortcut.shift) return false;
  const key = event.key.toLowerCase();
  const wanted = typeof shortcut.keys === 'string' ? [shortcut.keys] : shortcut.keys;
  return wanted.some((k) => k.toLowerCase() === key);
}

interface Entry {
  id: number;
  get: () => readonly Shortcut[];
}

const entries: Entry[] = [];
let nextId = 1;

/** Registra um grupo de atalhos. Quem registra por último tem prioridade (a tela da frente vence a de trás). Devolve o cancelamento. */
export function registerShortcuts(get: () => readonly Shortcut[]): () => void {
  const entry: Entry = { id: nextId++, get };
  entries.push(entry);
  return () => {
    const at = entries.indexOf(entry);
    if (at >= 0) entries.splice(at, 1);
  };
}

/** Procura o atalho da tecla (do mais novo ao mais antigo), executa e diz se algum tratou. */
export function dispatchKey(event: KeyInfo): boolean {
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    for (const shortcut of entries[i]?.get() ?? []) {
      if (matchesShortcut(event, shortcut)) {
        shortcut.handler();
        return true;
      }
    }
  }
  return false;
}

export const registeredCount = (): number => entries.length;
