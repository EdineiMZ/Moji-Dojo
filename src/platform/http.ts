/** Chamadas HTTP de saída (IA, por exemplo). No celular é o fetch do React Native. */
export const platformFetch = (url: string, init?: RequestInit): Promise<Response> => fetch(url, init);
