import { useDialogStore, type DialogButton } from './dialogStore';

export type { DialogButton };

/** Diálogo de aviso ou confirmação. No computador (o Alert do React Native não faz nada no web) é o modal do app (DialogHost). */
export function showAlert(title: string, message: string, buttons?: readonly DialogButton[]): void {
  useDialogStore.getState().open(title, message, buttons);
}
