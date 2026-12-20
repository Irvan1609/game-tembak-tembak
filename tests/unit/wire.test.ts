import { describe, expect, it } from 'vitest';
import { KEYFRAME_MS, SnapDecoder, SnapEncoder } from '../../src/mp/wire';
import type { MatchSnap, PlayerSnap } from '../../src/mp/protocol';

const A = 'aaaaaaaa-1111-4111-8111-111111111111', B = 'bbbbbbbb-2222-4222-8222-222222222222';
const p = (id: string, o: Partial<PlayerSnap> = {}): PlayerSnap => ({
  id, hp: 100, shield: 50, tags: 0, downs: 0, alive: true, out: false, respawnInMs: 0, protectedMs: 0, heading: null, ...o,
});
const snap = (players: PlayerSnap[], o: Partial<MatchSnap> = {}): MatchSnap => ({ phase: 'playing', startsInMs: 0, remainingMs: 300_000, players, ...o });

describe('format pesan ringkas', () => {
  it('bolak-balik: data dan kejadian sama setelah dikodekan ulang', () => {
    const enc = new SnapEncoder([A, B]), dec = new SnapDecoder([A, B]);
    const s = snap([p(A, { heading: 12.4 }), p(B, { hp: 0, shield: 0, downs: 1, alive: false, respawnInMs: 4200 })]);
    const m = enc.encode(s, [{ kind: 'tag', by: A, target: B, weapon: 'rocket' }, { kind: 'hit', by: A, target: B, dmg: 60, weapon: 'rocket', head: false, shieldBroke: true }], 1000)!;
    expect(JSON.stringify(m)).not.toContain(A); // id panjang tidak dikirim
    const r = dec.apply(JSON.parse(JSON.stringify(m)), 5000);
    expect(r.events).toEqual([{ kind: 'tag', by: A, target: B, weapon: 'rocket' }, { kind: 'hit', by: A, target: B, dmg: 60, weapon: 'rocket', head: false, shieldBroke: true }]);
    expect(r.snap.players).toEqual([p(A, { heading: 12 }), p(B, { hp: 0, shield: 0, downs: 1, alive: false, respawnInMs: 4200 })]);
    expect(r.snap.remainingMs).toBe(300_000);
  });

  it('hanya pemain yang berubah yang dikirim; tanpa perubahan tidak ada pesan', () => {
    const enc = new SnapEncoder([A, B]);
    enc.encode(snap([p(A), p(B)]), [], 0);
    expect(enc.encode(snap([p(A), p(B)]), [], 500)).toBeNull();
    const m = enc.encode(snap([p(A), p(B, { shield: 30 })]), [], 600)!;
    expect(m.r).toEqual([[1, 100, 30, 0, 0, 0, 0, -1]]);
    // keyframe: semua pemain lagi
    expect(enc.encode(snap([p(A), p(B, { shield: 30 })]), [], 600 + KEYFRAME_MS)!.r).toHaveLength(2);
  });

  it('arah kompas: perubahan < 3° tidak dikirim, dan tidak menumpuk diam-diam', () => {
    const enc = new SnapEncoder([A]);
    enc.encode(snap([p(A, { heading: 100 })]), [], 0);
    expect(enc.encode(snap([p(A, { heading: 102 })]), [], 500)).toBeNull();
    expect(enc.encode(snap([p(A, { heading: 102.4 })]), [], 1000)).toBeNull();
    expect(enc.encode(snap([p(A, { heading: 103 })]), [], 1500)!.r![0][7]).toBe(103);
    // melewati utara
    enc.encode(snap([p(A, { heading: 359 })]), [], 2000);
    expect(enc.encode(snap([p(A, { heading: 1 })]), [], 2500)).toBeNull();
  });

  it('hitung mundur berjalan sendiri di HP penerima tanpa pesan baru', () => {
    const enc = new SnapEncoder([A, B]), dec = new SnapDecoder([A, B]);
    const s = snap([p(A, { protectedMs: 2000 }), p(B, { hp: 0, alive: false, respawnInMs: 5000 })], { remainingMs: 60_000 });
    dec.apply(enc.encode(s, [], 0)!, 10_000);
    const later = dec.snapshot(13_000);
    expect(later.remainingMs).toBe(57_000);
    expect(later.players[0].protectedMs).toBe(0);
    expect(later.players[1].respawnInMs).toBe(2000);
    // waktu respawn lokal habis, tapi tetap tumbang sampai host mengirim respawn
    expect(dec.snapshot(16_000).players[1]).toMatchObject({ alive: false, respawnInMs: 0 });
    // tenggat yang sama tidak dikirim ulang
    const s2 = snap([p(A, { protectedMs: 1500 }), p(B, { hp: 0, alive: false, respawnInMs: 4500 })], { remainingMs: 59_500 });
    expect(enc.encode(s2, [], 500)).toBeNull();
  });

  it('hitung mundur awal dan pergantian fase', () => {
    const enc = new SnapEncoder([A, B]), dec = new SnapDecoder([A, B]);
    dec.apply(enc.encode(snap([p(A), p(B)], { phase: 'countdown', startsInMs: 3000, remainingMs: 300_000 }), [], 0)!, 0);
    expect(dec.snapshot(1000)).toMatchObject({ phase: 'countdown', startsInMs: 2000, remainingMs: 300_000 });
    const go = enc.encode(snap([p(A), p(B)], { phase: 'playing', remainingMs: 300_000 }), [{ kind: 'go' }], 3000)!;
    expect(go.ph).toBe(1);
    const r = dec.apply(go, 3000);
    expect(r.events).toEqual([{ kind: 'go' }]);
    expect(dec.snapshot(13_000).remainingMs).toBe(290_000);
  });

  it('pemain keluar dihapus dari snapshot penerima', () => {
    const enc = new SnapEncoder([A, B]), dec = new SnapDecoder([A, B]);
    dec.apply(enc.encode(snap([p(A), p(B)]), [], 0)!, 0);
    const r = dec.apply(enc.encode(snap([p(A)]), [{ kind: 'left', id: B }], 100)!, 100);
    expect(r.events).toEqual([{ kind: 'left', id: B }]);
    expect(r.snap.players.map((x) => x.id)).toEqual([A]);
  });

  it('nomor pemain yang tidak dikenal diabaikan', () => {
    const dec = new SnapDecoder([A]);
    const r = dec.apply({ t: 'd', r: [[7, 1, 1, 1, 1, 0, 0, -1]] }, 0);
    expect(r.snap.players).toEqual([]);
  });
});
