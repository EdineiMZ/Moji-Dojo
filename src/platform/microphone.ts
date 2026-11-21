/** O dispositivo tem microfone? No celular sempre assumimos que sim (o sistema avisa se faltar permissão). */
export const hasMicrophone = async (): Promise<boolean> => true;

/** Texto de ajuda quando o microfone não foi liberado. */
export const MIC_PERMISSION_HELP = 'Sem permissão do microfone. Libere nas configurações do dispositivo para gravar.';

/** Texto quando não existe nenhum microfone. */
export const NO_MIC_HELP = 'Não encontrei nenhum microfone neste dispositivo.';
