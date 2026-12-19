import { describe, expect, it } from 'vitest';
import { addScore, parseSave } from '../../src/platform/storage';

describe('parseSave', () => {
  it('data rusak -> default, tidak melempar', () => {
    expect(parseSave(null).settings.sfxVolume).toBe(0.8);
    expect(parseSave({ version: 99 }).bestScores).toEqual([]);
    expect(parseSave({ version: 1, settings: { sfxVolume: 7, haptics: 'ya' } }).settings).toMatchObject({ sfxVolume: 0.8, haptics: true });
  });
  it('skor diurutkan dan dibatasi 10', () => {
    const scores = Array.from({ length: 14 }, (_, i) => ({ score: i * 10, wave: 1, kills: 0, accuracy: 0.5, at: '' }));
    const s = parseSave({ version: 1, bestScores: scores });
    expect(s.bestScores).toHaveLength(10);
    expect(s.bestScores[0].score).toBe(130);
  });
});

describe('addScore', () => {
  it('rekor baru hanya bila lebih tinggi dari peringkat 1', () => {
    const s = parseSave(null);
    expect(addScore(s, { score: 100, wave: 2, kills: 3, accuracy: 0.5, at: '' })).toBe(true);
    expect(addScore(s, { score: 50, wave: 1, kills: 1, accuracy: 0.5, at: '' })).toBe(false);
    expect(addScore(s, { score: 150, wave: 3, kills: 5, accuracy: 0.5, at: '' })).toBe(true);
    expect(s.bestScores.map((b) => b.score)).toEqual([150, 100, 50]);
  });
});
