import { Alert } from 'react-native';
import type { DialogButton } from './dialogStore';

export type { DialogButton };

/** Diálogo de aviso ou confirmação. No celular é o Alert do sistema. */
export function showAlert(title: string, message: string, buttons?: readonly DialogButton[]): void {
  Alert.alert(title, message, buttons ? [...buttons] : undefined);
}
