import type { WebBackend } from './storage.web';

/**
 * Armazenamento do Windows. O app lê o progresso de forma síncrona na primeira renderização, então tudo é carregado do
 * arquivo (plugin store do Tauri) para a memória antes de o app abrir; depois, cada gravação vai para a memória na hora e
 * para o disco logo em seguida. O plugin grava o arquivo sem trocar de nome (uma queda no meio poderia truncá-lo), por isso
 * há uma cópia de segurança e snapshots por versão e por dia, e a abertura cai para a cópia se o principal estiver estragado.
 */

/** O arquivo chave/valor do plugin store (só o que usamos). */
export interface StoreHandle {
  entries: () => Promise<[string, unknown][]>;
  set: (key: string, value: unknown) => Promise<void>;
  delete: (key: string) => Promise<boolean>;
  save: () => Promise<void>;
}

/** Arquivos na pasta de dados do app. Os caminhos são relativos a ela. */
export interface DesktopFs {
  exists: (path: string) => Promise<boolean>;
  copy: (from: string, to: string) => Promise<void>;
  remove: (path: string) => Promise<void>;
  list: (dir: string) => Promise<string[]>;
  mkdir: (dir: string) => Promise<void>;
}

export interface DesktopStorageDeps {
  openStore: (file: string) => Promise<StoreHandle>;
  fs: DesktopFs;
  /** Versão do app, para o snapshot antes de uma atualização. */
  version: string;
  now: () => Date;
  /** Agenda a gravação adiada (setTimeout no app, controlado nos testes). */
  schedule: (run: () => void, ms: number) => unknown;
  cancel: (handle: unknown) => void;
  /** Avisa o que deu errado (vai para o console). */
  report?: (message: string, error?: unknown) => void;
}

export const MAIN_FILE = 'moji-dojo.json';
export const BACKUP_FILE = 'moji-dojo.bak.json';
export const SNAPSHOT_DIR = 'backups';
/** Chaves internas do arquivo (não são do app). */
const META_VERSION = '__lastVersion';
const META_DAILY = '__lastDaily';
const isMeta = (key: string) => key.startsWith('__');

/** Gravação adiada: junta várias mudanças seguidas numa só ida ao disco. */
export const SAVE_DELAY_MS = 300;
/** A cópia de segurança é renovada no máximo a cada tanto tempo (o principal acabou de ser gravado, então está inteiro). */
export const BACKUP_EVERY_MS = 10 * 60 * 1000;
const KEEP_UPDATE_SNAPSHOTS = 5;
const KEEP_DAILY_SNAPSHOTS = 7;

export interface DesktopStorage {
  backend: WebBackend;
  /** Grava agora o que estiver pendente. */
  flush: () => Promise<void>;
  /** O arquivo principal estava estragado e o app abriu com a cópia de segurança? */
  recoveredFromBackup: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

async function readAll(handle: StoreHandle): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const [key, value] of await handle.entries()) {
    if (typeof value === 'string') map.set(key, value);
  }
  return map;
}

/** Mantém só os `keep` snapshots mais novos de um tipo ("update" ou "daily"). O nome começa com o tipo e termina com a data. */
async function prune(deps: DesktopStorageDeps, kind: string, keep: number): Promise<void> {
  try {
    const names = (await deps.fs.list(SNAPSHOT_DIR)).filter((n) => n.startsWith(`${kind}-`)).sort();
    for (const name of names.slice(0, Math.max(0, names.length - keep))) await deps.fs.remove(`${SNAPSHOT_DIR}/${name}`);
  } catch (error) {
    deps.report?.('não consegui limpar snapshots antigos', error);
  }
}

async function snapshot(deps: DesktopStorageDeps, kind: 'update' | 'daily', label: string, keep: number): Promise<void> {
  try {
    await deps.fs.mkdir(SNAPSHOT_DIR);
    await deps.fs.copy(MAIN_FILE, `${SNAPSHOT_DIR}/${kind}-${label}.json`);
    await prune(deps, kind, keep);
  } catch (error) {
    deps.report?.('não consegui gravar o snapshot', error);
  }
}

/** Abre o arquivo principal; se estiver estragado, guarda uma cópia dele e tenta a cópia de segurança. */
async function openWithFallback(deps: DesktopStorageDeps): Promise<{ handle: StoreHandle; recovered: boolean }> {
  try {
    return { handle: await deps.openStore(MAIN_FILE), recovered: false };
  } catch (error) {
    deps.report?.('o arquivo de progresso não abriu; tentando a cópia de segurança', error);
  }
  try {
    if (await deps.fs.exists(MAIN_FILE)) await deps.fs.copy(MAIN_FILE, `moji-dojo.corrupt-${stamp(deps.now())}.json`);
  } catch (error) {
    deps.report?.('não consegui guardar o arquivo estragado', error);
  }
  if (await deps.fs.exists(BACKUP_FILE)) {
    await deps.fs.copy(BACKUP_FILE, MAIN_FILE);
    return { handle: await deps.openStore(MAIN_FILE), recovered: true };
  }
  await deps.fs.remove(MAIN_FILE).catch(() => undefined);
  return { handle: await deps.openStore(MAIN_FILE), recovered: false };
}

/** Carrega o progresso do disco para a memória e devolve o armazenamento síncrono que o app usa. */
export async function createDesktopStorage(deps: DesktopStorageDeps): Promise<DesktopStorage> {
  const { handle, recovered } = await openWithFallback(deps);
  const memory = await readAll(handle);
  const hadData = [...memory.keys()].some((k) => !isMeta(k));
  const dirty = new Map<string, string | null>();
  let timer: unknown = null;
  let lastBackup = 0;
  let saving: Promise<void> = Promise.resolve();

  const writePending = async (): Promise<void> => {
    if (dirty.size === 0) return;
    const batch = [...dirty];
    dirty.clear();
    try {
      for (const [key, value] of batch) {
        if (value === null) await handle.delete(key);
        else await handle.set(key, value);
      }
      await handle.save();
      const nowMs = deps.now().getTime();
      if (nowMs - lastBackup >= BACKUP_EVERY_MS) {
        lastBackup = nowMs;
        await deps.fs.copy(MAIN_FILE, BACKUP_FILE);
      }
    } catch (error) {
      deps.report?.('não consegui gravar o progresso', error);
      // Devolve ao que falta gravar, sem sobrescrever o que mudou nesse meio-tempo.
      for (const [key, value] of batch) if (!dirty.has(key)) dirty.set(key, value);
    }
  };

  const flush = (): Promise<void> => {
    if (timer !== null) {
      deps.cancel(timer);
      timer = null;
    }
    saving = saving.then(writePending);
    return saving;
  };

  const queue = (key: string, value: string | null) => {
    dirty.set(key, value);
    if (timer === null) {
      timer = deps.schedule(() => {
        timer = null;
        void flush();
      }, SAVE_DELAY_MS);
    }
  };

  // Snapshots: ao mudar de versão (antes de qualquer migração de dados do app) e uma vez por dia.
  const today = day(deps.now());
  if (hadData && memory.get(META_VERSION) !== deps.version) {
    await snapshot(deps, 'update', `${memory.get(META_VERSION) ?? 'antes'}-${stamp(deps.now())}`, KEEP_UPDATE_SNAPSHOTS);
  }
  if (hadData && memory.get(META_DAILY) !== today) {
    await snapshot(deps, 'daily', today, KEEP_DAILY_SNAPSHOTS);
  }
  memory.set(META_VERSION, deps.version);
  memory.set(META_DAILY, today);
  queue(META_VERSION, deps.version);
  queue(META_DAILY, today);

  const backend: WebBackend = {
    getItem: (name) => memory.get(name) ?? null,
    setItem: (name, value) => {
      memory.set(name, value);
      queue(name, value);
    },
    removeItem: (name) => {
      memory.delete(name);
      queue(name, null);
    },
  };

  await flush();
  return { backend, flush, recoveredFromBackup: recovered };
}

/** O armazenamento do Windows, depois de carregado pelo `bootPlatform`. Fica nulo no navegador e no celular. */
let active: DesktopStorage | null = null;
export const setDesktopStorage = (storage: DesktopStorage | null): void => {
  active = storage;
};
export const getDesktopStorage = (): DesktopStorage | null => active;
