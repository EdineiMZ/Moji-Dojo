import { invoke } from '@tauri-apps/api/core';
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart';
import { isDesktop } from './isDesktop';
import type { DesktopApp } from './desktopApp';

/** Windows: a bandeja é do Rust (comando set_close_to_tray) e o início com o Windows é o plugin autostart. */
export const desktopApp: DesktopApp = {
  available: isDesktop(),
  setCloseToTray: async (enabled) => {
    if (isDesktop()) await invoke('set_close_to_tray', { enabled });
  },
  autostartEnabled: async () => (isDesktop() ? isEnabled() : false),
  setAutostart: async (enabled) => {
    if (!isDesktop()) return;
    if (enabled) await enable();
    else await disable();
  },
};
