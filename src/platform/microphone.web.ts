/** Windows: procura entradas de áudio. Sem nenhuma, o app avisa em vez de ficar esperando uma permissão que nunca vem. */
export const hasMicrophone = async (): Promise<boolean> => {
  try {
    if (!navigator.mediaDevices?.enumerateDevices) return false;
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.some((d) => d.kind === 'audioinput');
  } catch {
    return false;
  }
};

export const MIC_PERMISSION_HELP =
  'Sem permissão do microfone. Clique em “Permitir” quando o Windows perguntar; se você bloqueou antes, libere o Moji Dojo em Configurações do Windows → Privacidade e segurança → Microfone.';

export const NO_MIC_HELP = 'Não encontrei nenhum microfone neste computador. Ligue um microfone ou fones com microfone e tente de novo.';
