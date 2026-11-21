import {
  BACKUP_EVERY_MS,
  BACKUP_FILE,
  createDesktopStorage,
  MAIN_FILE,
  SAVE_DELAY_MS,
  type DesktopFs,
  type DesktopStorageDeps,
  type StoreHandle,
} from './desktopStorage';

/** Um "disco" falso: arquivos são mapas chave/valor (ou o texto "CORROMPIDO"). */
class FakeDisk {
  files = new Map<string, Record<string, unknown> | 'CORROMPIDO'>();
  saves = 0;
  failSave = false;
  timers: { run: () => void; ms: number }[] = [];
  clock = new Date(2026, 10, 21, 10, 0, 0);

  fs: DesktopFs = {
    exists: async (path) => this.files.has(path) || [...this.files.keys()].some((k) => k.startsWith(`${path}/`)),
    copy: async (from, to) => {
      const content = this.files.get(from);
      if (content === undefined) throw new Error(`sem ${from}`);
      this.files.set(to, content === 'CORROMPIDO' ? content : { ...content });
    },
    remove: async (path) => void this.files.delete(path),
    list: async (dir) => [...this.files.keys()].filter((k) => k.startsWith(`${dir}/`)).map((k) => k.slice(dir.length + 1)),
    mkdir: async () => undefined,
  };

  openStore = async (file: string): Promise<StoreHandle> => {
    const content = this.files.get(file);
    if (content === 'CORROMPIDO') throw new Error('JSON inválido');
    const data: Record<string, unknown> = content ? { ...content } : {};
    return {
      entries: async () => Object.entries(data),
      set: async (k, v) => void (data[k] = v),
      delete: async (k) => delete data[k],
      save: async () => {
        if (this.failSave) throw new Error('disco cheio');
        this.saves += 1;
        this.files.set(file, { ...data });
      },
    };
  };

  deps(version = '2.46.0'): DesktopStorageDeps {
    return {
      openStore: this.openStore,
      fs: this.fs,
      version,
      now: () => this.clock,
      schedule: (run, ms) => {
        const timer = { run, ms };
        this.timers.push(timer);
        return timer;
      },
      cancel: (handle) => {
        this.timers = this.timers.filter((t) => t !== handle);
      },
      report: () => undefined,
    };
  }

  main(): Record<string, unknown> {
    return this.files.get(MAIN_FILE) as Record<string, unknown>;
  }
  snapshots(kind: string): string[] {
    return [...this.files.keys()].filter((k) => k.startsWith(`backups/${kind}-`)).sort();
  }
}

describe('armazenamento do Windows', () => {
  it('carrega o arquivo para a memória e lê de forma síncrona', async () => {
    const disk = new FakeDisk();
    disk.files.set(MAIN_FILE, { 'moji-dojo-progress': '{"a":1}', numero: 5 });
    const { backend } = await createDesktopStorage(disk.deps());
    expect(backend.getItem('moji-dojo-progress')).toBe('{"a":1}');
    expect(backend.getItem('numero')).toBeNull(); // só texto é do app
    expect(backend.getItem('nao-existe')).toBeNull();
  });

  it('grava na memória na hora e no disco depois do prazo, juntando mudanças seguidas', async () => {
    const disk = new FakeDisk();
    const { backend } = await createDesktopStorage(disk.deps());
    const before = disk.saves;
    backend.setItem('k', '1');
    backend.setItem('k', '2');
    backend.setItem('outra', 'x');
    expect(backend.getItem('k')).toBe('2');
    expect(disk.main().k).toBeUndefined(); // ainda não foi ao disco
    expect(disk.timers).toHaveLength(1);
    expect(disk.timers[0]?.ms).toBe(SAVE_DELAY_MS);
    disk.timers[0]?.run();
    await new Promise((r) => setTimeout(r, 0));
    expect(disk.main()).toMatchObject({ k: '2', outra: 'x' });
    expect(disk.saves).toBe(before + 1);
  });

  it('flush grava já o que está pendente e cancela o prazo', async () => {
    const disk = new FakeDisk();
    const { backend, flush } = await createDesktopStorage(disk.deps());
    backend.setItem('k', 'v');
    await flush();
    expect(disk.main().k).toBe('v');
    expect(disk.timers).toHaveLength(0);
  });

  it('apagar uma chave tira do disco', async () => {
    const disk = new FakeDisk();
    disk.files.set(MAIN_FILE, { k: 'v' });
    const { backend, flush } = await createDesktopStorage(disk.deps());
    backend.removeItem('k');
    expect(backend.getItem('k')).toBeNull();
    await flush();
    expect(disk.main().k).toBeUndefined();
  });

  it('se a gravação falhar, o app segue e a mudança é tentada de novo', async () => {
    const disk = new FakeDisk();
    const { backend, flush } = await createDesktopStorage(disk.deps());
    disk.failSave = true;
    backend.setItem('k', 'v');
    await expect(flush()).resolves.toBeUndefined();
    expect(backend.getItem('k')).toBe('v');
    disk.failSave = false;
    await flush();
    expect(disk.main().k).toBe('v');
  });

  describe('recuperação', () => {
    it('arquivo principal estragado: guarda uma cópia dele e abre com a cópia de segurança', async () => {
      const disk = new FakeDisk();
      disk.files.set(MAIN_FILE, 'CORROMPIDO');
      disk.files.set(BACKUP_FILE, { 'moji-dojo-progress': 'salvo' });
      const storage = await createDesktopStorage(disk.deps());
      expect(storage.recoveredFromBackup).toBe(true);
      expect(storage.backend.getItem('moji-dojo-progress')).toBe('salvo');
      expect([...disk.files.keys()].some((k) => k.startsWith('moji-dojo.corrupt-'))).toBe(true);
    });

    it('estragado e sem cópia: abre vazio, sem lançar erro', async () => {
      const disk = new FakeDisk();
      disk.files.set(MAIN_FILE, 'CORROMPIDO');
      const storage = await createDesktopStorage(disk.deps());
      expect(storage.recoveredFromBackup).toBe(false);
      expect(storage.backend.getItem('qualquer')).toBeNull();
    });

    it('primeira abertura (sem arquivo) não é recuperação', async () => {
      const storage = await createDesktopStorage(new FakeDisk().deps());
      expect(storage.recoveredFromBackup).toBe(false);
    });
  });

  describe('snapshots', () => {
    it('primeira abertura, sem dados, não cria snapshot', async () => {
      const disk = new FakeDisk();
      await createDesktopStorage(disk.deps());
      expect(disk.snapshots('update')).toHaveLength(0);
      expect(disk.snapshots('daily')).toHaveLength(0);
    });

    it('mudou de versão: guarda um snapshot antes de o app migrar; na mesma versão não', async () => {
      const disk = new FakeDisk();
      disk.files.set(MAIN_FILE, { 'moji-dojo-progress': 'p', __lastVersion: '2.45.0' });
      await createDesktopStorage(disk.deps('2.46.0'));
      expect(disk.snapshots('update')).toHaveLength(1);
      expect(disk.snapshots('update')[0]).toContain('2.45.0');
      expect((disk.files.get(disk.snapshots('update')[0] as string) as Record<string, unknown>)['moji-dojo-progress']).toBe('p');
      await createDesktopStorage(disk.deps('2.46.0'));
      expect(disk.snapshots('update')).toHaveLength(1);
    });

    it('um snapshot por dia', async () => {
      const disk = new FakeDisk();
      disk.files.set(MAIN_FILE, { 'moji-dojo-progress': 'p' });
      await createDesktopStorage(disk.deps());
      await createDesktopStorage(disk.deps());
      expect(disk.snapshots('daily')).toHaveLength(1);
      disk.clock = new Date(2026, 10, 22, 9, 0, 0);
      await createDesktopStorage(disk.deps());
      expect(disk.snapshots('daily')).toHaveLength(2);
    });

    it('guarda só os 7 snapshots diários mais novos', async () => {
      const disk = new FakeDisk();
      disk.files.set(MAIN_FILE, { 'moji-dojo-progress': 'p' });
      for (let d = 1; d <= 10; d += 1) {
        disk.clock = new Date(2026, 10, d, 9, 0, 0);
        await createDesktopStorage(disk.deps());
      }
      const kept = disk.snapshots('daily');
      expect(kept).toHaveLength(7);
      expect(kept[0]).toContain('2026-11-04');
      expect(kept[6]).toContain('2026-11-10');
    });
  });

  it('renova a cópia de segurança no máximo a cada 10 minutos (a primeira é feita já na abertura)', async () => {
    const disk = new FakeDisk();
    disk.files.set(MAIN_FILE, { 'moji-dojo-progress': 'inicio' });
    const { backend, flush } = await createDesktopStorage(disk.deps());
    expect(disk.files.get(BACKUP_FILE)).toMatchObject({ 'moji-dojo-progress': 'inicio' });
    backend.setItem('k', '1');
    await flush();
    expect(disk.files.get(BACKUP_FILE)).not.toHaveProperty('k'); // ainda dentro dos 10 minutos
    disk.clock = new Date(disk.clock.getTime() + BACKUP_EVERY_MS + 1000);
    backend.setItem('k', '2');
    await flush();
    expect(disk.files.get(BACKUP_FILE)).toMatchObject({ k: '2' });
  });
});
