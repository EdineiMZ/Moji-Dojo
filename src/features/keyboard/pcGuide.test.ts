import { matchesExercise, PC_EXERCISES, PC_SETUP_STEPS, PC_SHORTCUTS, PC_UNCONFIRMED } from './pcGuide';

describe('trilha do teclado do PC', () => {
  it('os atalhos confirmados pela Microsoft estão todos na lista', () => {
    const keys = PC_SHORTCUTS.map((s) => s.keys);
    for (const wanted of ['Alt + `', 'Windows + Espaço', 'Espaço', 'Enter', 'Esc', 'F6', 'F7', 'F8', 'F9', 'F10']) {
      expect(keys).toContain(wanted);
    }
  });

  it('o que a Microsoft não diz fica na lista de não confirmados, não nos passos', () => {
    expect(PC_UNCONFIRMED.length).toBeGreaterThanOrEqual(3);
    const taught = [...PC_SETUP_STEPS.flatMap((s) => s.lines), ...PC_SHORTCUTS.map((s) => s.label)].join(' ');
    expect(taught).not.toMatch(/nn|xtu|ltu/);
  });

  it('cada exercício tem o som, o resultado esperado e como chegar lá', () => {
    expect(PC_EXERCISES.length).toBeGreaterThanOrEqual(8);
    for (const e of PC_EXERCISES) {
      expect(e.romaji).toMatch(/^[a-z]+$/);
      expect(e.expected.length).toBeGreaterThan(0);
      expect(e.how.length).toBeGreaterThan(5);
    }
  });

  it('a conferência ignora espaços nas pontas e compara o texto normalizado', () => {
    expect(matchesExercise(' はる ', 'はる')).toBe(true);
    expect(matchesExercise('春', 'はる')).toBe(false);
    expect(matchesExercise('が', 'が')).toBe(true);
    expect(matchesExercise('が', 'が')).toBe(true);
  });
});
