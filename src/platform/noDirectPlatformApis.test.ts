// Sem @types/node no projeto: fs e path vêm por require, tipados só no que o teste usa.
interface Dirent {
  name: string;
  isDirectory: () => boolean;
}
const fs = require('fs') as {
  readdirSync: (dir: string, options: { withFileTypes: true }) => Dirent[];
  readFileSync: (file: string, encoding: 'utf8') => string;
};
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
};

/** O resto do app só chama a interface: estas APIs de plataforma ficam dentro de src/platform. */
const FORBIDDEN = [/from 'expo-speech-recognition'/, /from 'expo-secure-store'/, /Alert\.alert\(/, /Linking\.openURL/, /Share\.share\(/, /from 'expo-sharing'/, /from 'expo-haptics'/, /expo-sqlite\/kv-store/];
const ALLOWED = [/src[\\/]platform[\\/]/, /\.test\.tsx?$/];

const root = process.cwd();

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) return [];
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
  });

describe('quem pode chamar as APIs de plataforma', () => {
  it('nenhum arquivo fora de src/platform usa Linking.openURL, Share.share, expo-sharing, expo-haptics ou o kv-store', () => {
    const offenders = [...walk(path.join(root, 'src')), ...walk(path.join(root, 'app'))]
      .filter((file) => !ALLOWED.some((allowed) => allowed.test(file)))
      .filter((file) => FORBIDDEN.some((forbidden) => forbidden.test(fs.readFileSync(file, 'utf8'))))
      .map((file) => path.relative(root, file));
    expect(offenders).toEqual([]);
  });
});
