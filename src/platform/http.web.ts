import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { isDesktop } from './isDesktop';

/**
 * No app de Windows as chamadas saem pelo plugin HTTP do Tauri (cliente em Rust): sem CORS e só para os endereços liberados nas
 * permissões da janela. No navegador comum é o fetch normal.
 */
export const platformFetch = (url: string, init?: RequestInit): Promise<Response> => (isDesktop() ? tauriFetch(url, init) : fetch(url, init));
