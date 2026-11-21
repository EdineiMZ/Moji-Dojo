import { createDesktopScheduler, MAX_DELAY_MS, MAX_SCHEDULED, type DesktopSchedulerDeps } from './desktopScheduler';

const NOW = new Date(2026, 10, 21, 10, 0, 0).getTime();

function setup(over: Partial<DesktopSchedulerDeps> = {}) {
  const timers: { run: () => void; ms: number; cleared: boolean }[] = [];
  const notify = jest.fn();
  const deps: DesktopSchedulerDeps = {
    notify,
    permission: async () => 'granted',
    askPermission: async () => true,
    now: () => NOW,
    setTimer: (run, ms) => {
      const t = { run, ms, cleared: false };
      timers.push(t);
      return t;
    },
    clearTimer: (h) => {
      (h as { cleared: boolean }).cleared = true;
    },
    ...over,
  };
  return { scheduler: createDesktopScheduler(deps), timers, notify };
}

const at = (offsetMs: number, n = 1) => ({ at: new Date(NOW + offsetMs), kind: 'daily' as const, title: `t${n}`, body: `b${n}` });

describe('lembretes do Windows', () => {
  it('cada lembrete futuro vira um temporizador no horário certo, e dispara a notificação', async () => {
    const { scheduler, timers, notify } = setup();
    await expect(scheduler.schedule([at(60_000, 1), at(3_600_000, 2)])).resolves.toBe(2);
    expect(timers.map((t) => t.ms)).toEqual([60_000, 3_600_000]);
    timers[0]?.run();
    expect(notify).toHaveBeenCalledWith('t1', 'b1');
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('lembretes que já passaram ou estão longe demais ficam de fora', async () => {
    const { scheduler, timers } = setup();
    await expect(scheduler.schedule([at(-1000), at(0), at(MAX_DELAY_MS + 1), at(5000)])).resolves.toBe(1);
    expect(timers).toHaveLength(1);
  });

  it('agendar de novo troca o plano: os temporizadores antigos são cancelados', async () => {
    const { scheduler, timers } = setup();
    await scheduler.schedule([at(1000), at(2000)]);
    await scheduler.schedule([at(3000)]);
    expect(timers.filter((t) => !t.cleared).map((t) => t.ms)).toEqual([3000]);
    expect(scheduler.pending()).toBe(1);
  });

  it('cancelar tudo limpa os temporizadores', async () => {
    const { scheduler, timers } = setup();
    await scheduler.schedule([at(1000), at(2000)]);
    await scheduler.cancelAll();
    expect(timers.every((t) => t.cleared)).toBe(true);
    expect(scheduler.pending()).toBe(0);
  });

  it('agenda no máximo 40 lembretes', async () => {
    const { scheduler } = setup();
    const plan = Array.from({ length: 60 }, (_, i) => at(1000 * (i + 1), i));
    await expect(scheduler.schedule(plan)).resolves.toBe(MAX_SCHEDULED);
  });

  it('um erro ao mostrar a notificação não derruba o app', async () => {
    const { scheduler, timers } = setup({ notify: () => Promise.reject(new Error('sem permissão')) });
    await scheduler.schedule([at(1000)]);
    expect(() => timers[0]?.run()).not.toThrow();
  });

  it('o teste sai em 3 segundos com a mensagem do Mochi', async () => {
    const { scheduler, timers, notify } = setup();
    await scheduler.sendTest();
    expect(timers[0]?.ms).toBe(3000);
    timers[0]?.run();
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('Mochi'), expect.stringContaining('funcionando'));
  });
});
