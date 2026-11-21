/** A janela do Tauri injeta este objeto antes do app carregar; ele é a marca de que estamos no app de Windows. */
const TAURI_MARK = '__TAURI_INTERNALS__';

/** Estamos rodando dentro do app de desktop (Tauri)? É a única checagem de plataforma desktop do projeto. */
export function isDesktop(): boolean {
  return (globalThis as Record<string, unknown>)[TAURI_MARK] !== undefined;
}
