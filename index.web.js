// Entrada do app no computador: antes de montar as telas, carrega o progresso do disco (ver src/platform/boot.web.ts).
import { bootPlatform } from './src/platform/boot';

bootPlatform().then(() => {
  require('expo-router/entry');
});
