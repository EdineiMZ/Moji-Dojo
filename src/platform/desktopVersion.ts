import { getVersion } from '@tauri-apps/api/app';
import { isDesktop } from './isDesktop';

/** A versão do app de Windows, como o Tauri a conhece (a do instalador). Fica nula até o `bootPlatform` carregar. */
let desktopVersion: string | null = null;

export async function loadDesktopVersion(): Promise<void> {
  if (!isDesktop()) return;
  try {
    desktopVersion = await getVersion();
  } catch {
    desktopVersion = null;
  }
}

export const getDesktopVersion = (): string | null => desktopVersion;
