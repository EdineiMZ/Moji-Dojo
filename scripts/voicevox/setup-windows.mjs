// Prepara o motor do VOICEVOX para o app de Windows (desktop/src-tauri/resources/voicevox). Uso: npm run voicevox:windows
//
// Reúne o que vai DENTRO do instalador: a DLL do VOICEVOX CORE, o ONNX Runtime do VOICEVOX, o dicionário do Open JTalk e os
// avisos de licença. As vozes (.vvm) NÃO entram: a pessoa baixa as que quiser dentro do app, aceitando os termos de cada personagem.
// Nada disso vai para o git (binários grandes e com termos próprios; ver .gitignore). O CI roda este script antes de compilar.
import { spawnSync } from 'node:child_process';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const CORE_VERSION = '0.17.1';
const ONNX_VERSION = '1.17.3';
const DICT_URL = 'https://github.com/r9y9/open_jtalk/releases/download/v1.11.1/open_jtalk_dic_utf_8-1.11.tar.gz';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const work = join(root, 'vendor', 'voicevox-win');
const target = join(root, 'desktop', 'src-tauri', 'resources', 'voicevox');
const androidDict = join(root, 'vendor', 'voicevox', 'files', 'dict');

const log = (message) => console.log(`[voicevox:windows] ${message}`);

async function download(url, file) {
  mkdirSync(dirname(file), { recursive: true });
  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok || !response.body) throw new Error(`Falha ao baixar ${url}: ${response.status}`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(file));
}

function run(file, args, options = {}) {
  const result = spawnSync(file, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) throw new Error(`${file} terminou com erro (${result.status ?? result.error?.message}).`);
}

function find(dir, predicate) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...find(full, predicate));
    else if (predicate(full)) out.push(full);
  }
  return out;
}

function copyDir(from, to) {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from)) {
    const source = join(from, name);
    if (statSync(source).isDirectory()) copyDir(source, join(to, name));
    else copyFileSync(source, join(to, name));
  }
}

/** Ambiente sem PSModulePath: chamado a partir do PowerShell 7 (é o caso do CI), o 5.1 herdaria os módulos do 7 e o Expand-Archive falharia. */
function windowsPowerShellEnv() {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'psmodulepath'));
}

function extractZip(zip, into) {
  mkdirSync(into, { recursive: true });
  run('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${into}' -Force`], { env: windowsPowerShellEnv() });
}

function extractTgz(tgz, into) {
  mkdirSync(into, { recursive: true });
  // Caminhos relativos à pasta de trabalho: o tar do Git Bash toma o "E:" de um caminho por um endereço de rede.
  const rel = (p) => relative(work, p).split(sep).join('/');
  run('tar', ['-xzf', rel(tgz), '-C', rel(into)], { cwd: work });
}

async function main() {
  mkdirSync(work, { recursive: true });
  mkdirSync(join(target, 'licenses'), { recursive: true });

  // 1) VOICEVOX CORE (DLL)
  const coreZip = join(work, `core-${CORE_VERSION}.zip`);
  const coreDir = join(work, `core-${CORE_VERSION}`);
  if (!existsSync(coreDir)) {
    log(`Baixando o VOICEVOX CORE ${CORE_VERSION}...`);
    await download(`https://github.com/VOICEVOX/voicevox_core/releases/download/${CORE_VERSION}/voicevox_core-windows-x64-${CORE_VERSION}.zip`, coreZip);
    extractZip(coreZip, coreDir);
  }
  const coreDll = find(coreDir, (f) => f.endsWith('voicevox_core.dll'))[0];
  if (!coreDll) throw new Error('voicevox_core.dll não veio no pacote.');
  copyFileSync(coreDll, join(target, 'voicevox_core.dll'));
  const coreLicense = find(coreDir, (f) => f.endsWith('LICENSE'))[0];
  if (coreLicense) copyFileSync(coreLicense, join(target, 'licenses', 'VOICEVOX-CORE-LICENSE.txt'));

  // 2) ONNX Runtime do VOICEVOX (CPU)
  const ortTgz = join(work, `onnxruntime-${ONNX_VERSION}.tgz`);
  const ortDir = join(work, `onnxruntime-${ONNX_VERSION}`);
  if (!existsSync(ortDir)) {
    log(`Baixando o ONNX Runtime do VOICEVOX ${ONNX_VERSION}...`);
    await download(`https://github.com/VOICEVOX/onnxruntime-builder/releases/download/voicevox_onnxruntime-${ONNX_VERSION}/voicevox_onnxruntime-win-x64-${ONNX_VERSION}.tgz`, ortTgz);
    extractTgz(ortTgz, ortDir);
  }
  const ortDll = find(ortDir, (f) => f.endsWith('voicevox_onnxruntime.dll'))[0];
  if (!ortDll) throw new Error('voicevox_onnxruntime.dll não veio no pacote.');
  copyFileSync(ortDll, join(target, 'voicevox_onnxruntime.dll'));
  for (const [suffix, name] of [['TERMS.txt', 'VOICEVOX-ONNX-RUNTIME-TERMS.txt'], ['third-party-notices.html', 'ONNX-RUNTIME-THIRD-PARTY-NOTICES.html']]) {
    const file = find(ortDir, (f) => f.endsWith(suffix))[0];
    if (file) copyFileSync(file, join(target, 'licenses', name));
  }

  // 3) Dicionário do Open JTalk (o mesmo do app de celular; se já estiver em vendor, reaproveita)
  const dictTarget = join(target, 'dict');
  let dictRoot = find(androidDict, (f) => f.endsWith('sys.dic'))[0];
  if (!dictRoot) {
    const dictTgz = join(work, 'open_jtalk_dic.tar.gz');
    const dictDir = join(work, 'dict');
    if (!existsSync(dictDir)) {
      log('Baixando o dicionário do Open JTalk...');
      await download(DICT_URL, dictTgz);
      extractTgz(dictTgz, dictDir);
    }
    dictRoot = find(dictDir, (f) => f.endsWith('sys.dic'))[0];
  }
  if (!dictRoot) throw new Error('O dicionário do Open JTalk não foi encontrado.');
  rmSync(dictTarget, { recursive: true, force: true });
  copyDir(dirname(dictRoot), join(dictTarget, 'open_jtalk_dic_utf_8-1.11'));
  const copying = find(dirname(dictRoot), (f) => f.endsWith('COPYING'))[0];
  if (copying) copyFileSync(copying, join(target, 'licenses', 'OPEN-JTALK-DICTIONARY-COPYING.txt'));

  writeFileSync(
    join(target, 'LEIA-ME.txt'),
    `VOICEVOX CORE ${CORE_VERSION}, ONNX Runtime ${ONNX_VERSION} e dicionário do Open JTalk. As vozes são baixadas dentro do app.\nCréditos: "VOICEVOX:<nome do personagem>". Termos: https://voicevox.hiroshiba.jp/term/\n`,
    'utf8',
  );
  log(`Pronto em ${target}`);
}

main().catch((error) => {
  console.error(`[voicevox:windows] ERRO: ${error.message}`);
  process.exit(1);
});
