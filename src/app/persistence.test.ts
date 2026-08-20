import { describe, expect, it } from 'vitest';
import { DEFAULT_SAVE, loadSave, migrateSave, storeSave } from './persistence';

describe('save persistence', () => {
  it('migrates and clamps compatible values', () => {
    const save = migrateSave({
      version: 99,
      unlocked: 40,
      onboardingSeen: true,
      settings: { masterVolume: 4, reducedMotion: true },
      records: { 'level-01': { stars: 3, bestMoves: 1, bestTime: 1200 } },
    });
    expect(save.version).toBe(1);
    expect(save.unlocked).toBe(12);
    expect(save.settings.masterVolume).toBe(1);
    expect(save.settings.reducedMotion).toBe(true);
    expect(save.records['level-01']?.stars).toBe(3);
  });

  it('survives corrupt storage and round-trips valid data', () => {
    expect(loadSave({ getItem: () => '{broken' })).toEqual(DEFAULT_SAVE);
    let saved = '';
    storeSave(DEFAULT_SAVE, { setItem: (_key, value) => (saved = value) });
    expect(JSON.parse(saved)).toEqual(DEFAULT_SAVE);
  });
});
