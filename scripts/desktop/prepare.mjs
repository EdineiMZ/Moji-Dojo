// Prepara o que o instalador do Windows leva: o texto de licença (licença do app em português + avisos de terceiros) e o motor
// do VOICEVOX. Roda antes do `tauri build` (npm run desktop:build) e no CI. Uso: node scripts/desktop/prepare.mjs
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = join(root, 'desktop', 'src-tauri', 'installer');

/** Tira a sintaxe de Markdown que não faz sentido numa janela de texto simples (links, negrito, tabelas viram linhas). */
export function plainText(markdown) {
  return markdown
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1 ($2)')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\|\s*-+.*$/gm, '')
    .replace(/^\|\s*(.*?)\s*\|?$/gm, (_, row) => row.split('|').map((c) => c.trim()).join(' · '))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** O texto da página de licença do instalador. */
export function buildLicenseText(license, notice) {
  return `${plainText(license)}\n\n${'='.repeat(60)}\n\n${plainText(notice)}\n`;
}

function main() {
  mkdirSync(out, { recursive: true });
  const license = readFileSync(join(root, 'LICENCA.pt-BR.md'), 'utf8');
  const notice = readFileSync(join(root, 'NOTICE.md'), 'utf8');
  // UTF-8 com BOM e quebras de linha do Windows: é assim que o NSIS Unicode mostra os acentos certos.
  const text = `﻿${buildLicenseText(license, notice).replace(/\r?\n/g, '\r\n')}`;
  writeFileSync(join(out, 'LICENCA.txt'), text, 'utf8');
  console.log('[desktop] licença do instalador gerada em desktop/src-tauri/installer/LICENCA.txt');

  // O banco de frases do celular (o mesmo arquivo) segue para dentro do instalador, aberto só para leitura pelo app.
  copyFileSync(join(root, 'assets', 'sentences.db'), join(root, 'desktop', 'src-tauri', 'resources', 'sentences.db'));
  console.log('[desktop] banco de frases copiado para resources/sentences.db');

  // Licenças das bibliotecas Rust (texto completo para o instalador e lista para a tela de créditos).
  const rust = spawnSync(process.execPath, [join(root, 'scripts', 'desktop', 'rust-licenses.mjs')], { stdio: 'inherit' });
  if (rust.status !== 0) process.exit(rust.status ?? 1);

  const engine = join(root, 'desktop', 'src-tauri', 'resources', 'voicevox', 'voicevox_core.dll');
  if (!existsSync(engine)) {
    console.log('[desktop] motor do VOICEVOX ausente: baixando (npm run voicevox:windows)...');
    const result = spawnSync(process.execPath, [join(root, 'scripts', 'voicevox', 'setup-windows.mjs')], { stdio: 'inherit' });
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
