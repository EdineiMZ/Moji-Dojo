import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { dispatchKey, registerShortcuts, type KeyInfo, type Shortcut } from './shortcuts';

let listening = false;

const isField = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable === true;
};

/** Um único ouvinte de teclado para o app inteiro (só no web). */
function ensureListener(): void {
  if (listening || Platform.OS !== 'web' || typeof document === 'undefined') return;
  listening = true;
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    const info: KeyInfo = {
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      shiftKey: event.shiftKey,
      inField: isField(event.target),
    };
    if (dispatchKey(info)) event.preventDefault();
  });
}

/** Atalhos de uma tela: valem só enquanto ela está em foco. No celular não fazem nada. */
export function useShortcuts(shortcuts: readonly Shortcut[]): void {
  const latest = useRef(shortcuts);
  // A ref guarda os atalhos mais novos da tela (o registro lê dela na hora da tecla).
  useEffect(() => {
    latest.current = shortcuts;
  });
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'web') return undefined;
      ensureListener();
      return registerShortcuts(() => latest.current);
    }, []),
  );
}

/** Atalhos do app inteiro (navegação): valem em qualquer tela, enquanto o componente existir. */
export function useGlobalShortcuts(shortcuts: readonly Shortcut[]): void {
  const latest = useRef(shortcuts);
  useEffect(() => {
    latest.current = shortcuts;
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    ensureListener();
    return registerShortcuts(() => latest.current);
  }, []);
}
