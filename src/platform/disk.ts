import { Paths } from 'expo-file-system';

/** Espaço livre no armazenamento, em bytes. */
export const availableDiskSpace = (): number => Paths.availableDiskSpace;
