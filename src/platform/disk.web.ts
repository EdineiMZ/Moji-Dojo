/** No computador o espaço livre não é consultado aqui (o disco costuma ter de sobra): a conta nunca bloqueia o download. */
export const availableDiskSpace = (): number => Number.POSITIVE_INFINITY;
