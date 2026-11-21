import { isWebPlatform } from '@/theme/desktop';

/**
 * No computador, os textos de instrução falam de mouse, não de dedo: "Toque em X" vira "Clique em X". Só mexe nas frases de
 * instrução (verbo + preposição), então palavras soltas do conteúdo de estudo ficam como estão.
 */
const RULES: readonly (readonly [RegExp, string])[] = [
  [/\bToque (em|no|na|nos|nas|duas vezes|e segure)\b/g, 'Clique $1'],
  [/\btoque (em|no|na|nos|nas|duas vezes|e segure)\b/g, 'clique $1'],
  [/\bToque\b(?=[ ,.:;])/g, 'Clique'],
  [/\btoque\b(?= (para|aqui|nele|nela|neles|nelas)\b)/g, 'clique'],
  [/\bao tocar\b/g, 'ao clicar'],
  [/\bTocar (em|no|na|nos|nas)\b/g, 'Clicar $1'],
  [/\btocar (em|no|na|nos|nas)\b/g, 'clicar $1'],
  [/\bsegure o dedo\b/g, 'segure o botão do mouse'],
  [/\bcom o dedo\b/g, 'com o mouse'],
  [/\bo dedo\b/g, 'o mouse'],
  [/\bdo dedo\b/g, 'do mouse'],
];

/** O texto como deve aparecer no computador. Fora dele (celular) volta igual. */
export function desktopCopy(text: string, desktop: boolean = isWebPlatform): string {
  if (!desktop) return text;
  let out = text;
  for (const [pattern, replacement] of RULES) out = out.replace(pattern, replacement);
  return out;
}
