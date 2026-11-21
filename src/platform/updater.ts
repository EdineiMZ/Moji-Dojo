import type { DesktopUpdater } from '@/features/updates/desktopUpdate';

/** No celular não há atualizador embutido: a versão nova é um APK que a pessoa baixa (ver features/updates/release.ts). */
export const desktopUpdater: DesktopUpdater | null = null;
