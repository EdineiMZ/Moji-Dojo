// Reúne as licenças das bibliotecas Rust que entram no app de Windows (cargo metadata). Gera:
//  - desktop/src-tauri/resources/licenses/THIRD-PARTY-RUST.txt: lista + texto das licenças de cada pacote (vai no instalador);
//  - src/content/openSourceDesktop.ts: a lista resumida mostrada em Ajustes → Créditos e licenças.
// Uso: node scripts/desktop/rust-licenses.mjs (o `npm run desktop:prepare` chama). Precisa do cargo.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const tauriDir = join(root, 'desktop', 'src-tauri');

/** Pacotes de terceiros que entram no Windows (sem o próprio app). */
export function thirdPartyPackages(metadata) {
  return metadata.packages
    .filter((p) => p.source)
    .map((p) => ({ name: p.name, version: p.version, license: (p.license ?? 'sem licença informada').trim(), repository: p.repository ?? '', dir: dirname(p.manifest_path) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}

const LICENSE_FILE = /^(licen[sc]e|copying|notice|unlicense)([-_.].*)?$/i;

function licenseTexts(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => LICENSE_FILE.test(name))
    .sort()
    .map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8').trim() }))
    .filter((f) => f.text.length > 0);
}

/** O texto do arquivo THIRD-PARTY-RUST.txt. */
export function buildNoticeText(packages) {
  const parts = [
    'Bibliotecas Rust usadas no app de Windows do Moji Dojo. Cada uma segue a licença indicada; o texto completo vem logo abaixo do nome.',
    `Total: ${packages.length} pacotes.`,
    '',
  ];
  for (const p of packages) {
    parts.push('='.repeat(72), `${p.name} ${p.version}`, `Licença: ${p.license}`, p.repository ? `Origem: ${p.repository}` : '', '');
    const files = licenseTexts(p.dir);
    if (files.length === 0) parts.push('(o pacote não traz arquivo de licença; vale a licença indicada acima)');
    for (const f of files) parts.push(`--- ${f.name} ---`, f.text, '');
  }
  return `${parts.join('\n')}\n`;
}

/** Quantos pacotes há por licença, do mais comum ao menos comum. */
export function groupByLicense(packages) {
  const map = new Map();
  for (const p of packages) map.set(p.license, (map.get(p.license) ?? 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([license, count]) => ({ license, count }));
}

function main() {
  const result = spawnSync('cargo', ['metadata', '--format-version', '1', '--filter-platform', 'x86_64-pc-windows-msvc'], { cwd: tauriDir, encoding: 'utf8', maxBuffer: 1 << 28, shell: process.platform === 'win32' });
  if (result.status !== 0) {
    console.error('[licenças] cargo metadata falhou:', result.stderr?.slice(0, 400));
    process.exit(1);
  }
  const packages = thirdPartyPackages(JSON.parse(result.stdout));
  mkdirSync(join(tauriDir, 'resources', 'licenses'), { recursive: true });
  writeFileSync(join(tauriDir, 'resources', 'licenses', 'THIRD-PARTY-RUST.txt'), buildNoticeText(packages), 'utf8');

  const summary = {
    total: packages.length,
    byLicense: groupByLicense(packages),
    packages: packages.map((p) => `${p.name} ${p.version}`),
  };
  writeFileSync(
    join(root, 'src', 'content', 'openSourceDesktop.ts'),
    `// Gerado por scripts/desktop/rust-licenses.mjs (cargo metadata): não edite à mão.\n/** As bibliotecas Rust do app de Windows e as licenças delas. O texto completo vai no instalador (licenses/THIRD-PARTY-RUST.txt). */\nexport const DESKTOP_OPEN_SOURCE = ${JSON.stringify(summary, null, 2)} as const;\n`,
    'utf8',
  );
  console.log(`[licenças] ${packages.length} pacotes Rust listados`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
