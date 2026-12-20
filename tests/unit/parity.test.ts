// Fitur paket besar: banyak senjata, granat, boss acak, power-up, progres lokal, mode tim / satu nyawa.
import { describe, expect, it } from 'vitest';
import { EVEN_LOADOUT, GEAR, PLAYER, WEAPONS, WEAPON_IDS } from '../../src/data/balance';
import { BOSS_EVERY, BOSS_IDS, MAX_POWER_LEVEL, offerPowers } from '../../src/game/defs';
import { lastBossWave, makeWave, overchargeLevel, shuffleBosses } from '../../src/game/waves';
import { rng } from '../../src/game/rng';
import { Arsenal } from '../../src/game/weapons';
import {
  buyWeapon, CRATES_PER_DAY, creditsForMatch, creditsForRun, equipCosmetic, equipWeapon, freshProgress, grantCrates,
  openCrate, parseProgress, rankOf, rollRarity,
} from '../../src/game/progress';
import { DEFAULT_CONFIG, Match, PVP, pvpDamage } from '../../src/mp/match';
import { SnapDecoder, SnapEncoder } from '../../src/mp/wire';
import { parseClientMsg } from '../../src/mp/protocol';

describe('senjata', () => {
  it('12 senjata, tiap kelas punya angka masuk akal', () => {
    expect(WEAPON_IDS.length).toBe(12);
    for (const id of WEAPON_IDS) {
      const w = WEAPONS[id];
      expect(w.magazine).toBeGreaterThan(0);
      expect(w.fireRate).toBeGreaterThan(0);
      expect(w.pvp.head).toBeGreaterThanOrEqual(w.pvp.body);
    }
  });
  it('burst: satu tekan mengeluarkan 3 peluru walau tombol dilepas', () => {
    const a = new Arsenal({ primary: 'trisula', secondary: 'pistol', gear: 'frag' });
    expect(a.tryFire(0, true)).toBe('shot');
    expect(a.burstPending).toBe(true);
    let shots = 1;
    for (let t = 10; t < 400; t += 10) if (a.burstPending && a.tryFire(t, false) === 'shot') shots++;
    expect(shots).toBe(WEAPONS.trisula.burst ?? 3);
    expect(a.burstPending).toBe(false);
  });
  it('dua slot: utama dan cadangan; senjata ganda digabung', () => {
    expect(new Arsenal({ primary: 'gada', secondary: 'badak', gear: 'smoke' }).slots).toEqual(['gada', 'badak']);
    expect(new Arsenal({ primary: 'smg', secondary: 'smg', gear: 'frag' }).slots).toEqual(['smg']);
  });
  it('granat: 3 per permainan, ada jeda antar lemparan', () => {
    const a = new Arsenal({ primary: 'smg', secondary: 'pistol', gear: 'flash' });
    expect(a.throwGear(0)).toBe(true);
    expect(a.throwGear(100)).toBe(false);
    expect(a.throwGear(5000)).toBe(true);
    expect(a.throwGear(10000)).toBe(true);
    expect(a.throwGear(20000)).toBe(false);
    expect(a.gearLeft).toBe(0);
  });
});

describe('solo: boss acak dan overcharge', () => {
  it('tiap boss muncul sekali per run dalam urutan acak, lalu gelombang overcharge', () => {
    const order = shuffleBosses(rng(7));
    expect([...order].sort()).toEqual([...BOSS_IDS].sort());
    const seen = [];
    for (let n = BOSS_EVERY; n <= lastBossWave(order); n += BOSS_EVERY) seen.push(makeWave(n, rng(n), order).bossId);
    expect(seen).toEqual(order);
    expect(overchargeLevel(lastBossWave(order), order)).toBe(0);
    expect(overchargeLevel(lastBossWave(order) + 1, order)).toBe(1);
    expect(makeWave(lastBossWave(order) + 1, rng(1), order).overcharge).toBe(1);
  });
  it('drone baru muncul bertahap: penyeruduk dari gelombang 3, penyergap dari 6', () => {
    const kinds = (n: number) => new Set(makeWave(n, rng(n * 13)).spawns.map((s) => s.kind));
    expect(kinds(2).has('charger')).toBe(false);
    expect(kinds(3).has('charger')).toBe(true);
    expect(kinds(5).has('ambusher')).toBe(false);
    expect(kinds(6).has('ambusher')).toBe(true);
  });
  it('boss kembar muncul berdua', () => {
    const order = ['kembar', ...BOSS_IDS.filter((b) => b !== 'kembar')] as typeof BOSS_IDS;
    expect(makeWave(BOSS_EVERY, rng(3), order).spawns.filter((s) => s.kind === 'boss').length).toBe(2);
  });
  it('power-up: 3 pilihan berbeda, yang sudah level maksimal tidak ditawarkan', () => {
    const o = offerPowers({}, rng(2));
    expect(new Set(o).size).toBe(3);
    const full = offerPowers({ tambal: MAX_POWER_LEVEL, kejut: MAX_POWER_LEVEL, mata: MAX_POWER_LEVEL, sahabat: MAX_POWER_LEVEL, tembus: MAX_POWER_LEVEL }, rng(2));
    expect(full.sort()).toEqual(['peti', 'serpih']);
  });
});

describe('progres lokal', () => {
  it('kredit dari run dan pertandingan; latihan tidak memberi kredit', () => {
    expect(creditsForRun({ kills: 10, bosses: 1, wave: 6, practice: false })).toBe(20 + 40 + 25);
    expect(creditsForRun({ kills: 10, bosses: 1, wave: 6, practice: true })).toBe(0);
    expect(creditsForMatch(3, true)).toBe(30 + 30 + 50);
  });
  it('peti suplai: paling banyak 10 per hari, tidak dijual', () => {
    const p = freshProgress();
    expect(grantCrates(p, 7, '2026-12-19')).toBe(7);
    expect(grantCrates(p, 7, '2026-12-19')).toBe(CRATES_PER_DAY - 7);
    expect(grantCrates(p, 1, '2026-12-20')).toBe(1);
    expect(p.crates).toBe(11);
  });
  it('isi peti: kelangkaan sesuai peluang; duplikat jadi kredit', () => {
    expect(rollRarity(0.1)).toBe('biasa');
    expect(rollRarity(0.6)).toBe('langka');
    expect(rollRarity(0.9)).toBe('epik');
    expect(rollRarity(0.99)).toBe('legenda');
    const p = freshProgress();
    p.crates = 2;
    const seq = (...xs: number[]) => () => xs.shift() ?? 0;
    const a = openCrate(p, seq(0, 0.3))!; // biasa, Jejak hijau (belum punya)
    expect(a.cosmetic?.id).toBe('tracer-hijau');
    const b = openCrate(p, seq(0, 0.3))!; // sama lagi: jadi kredit
    expect(b.cosmetic).toBeNull();
    expect(b.credits).toBeGreaterThan(0);
    expect(openCrate(p)).toBeNull();
    expect(equipCosmetic(p, a.cosmetic!.id)).toBe(true);
  });
  it('beli dan pasang senjata; pasang ke slot lain = bertukar', () => {
    const p = freshProgress();
    expect(buyWeapon(p, 'rajawali')).toBe(false); // kredit kurang
    p.credits = 5000;
    expect(buyWeapon(p, 'rajawali')).toBe(true);
    expect(p.credits).toBe(5000 - WEAPONS.rajawali.price);
    expect(equipWeapon(p, 'primary', 'rajawali')).toBe(true);
    expect(equipWeapon(p, 'secondary', 'rajawali')).toBe(true);
    expect(p.loadout.secondary).toBe('rajawali');
    expect(p.loadout.primary).not.toBe('rajawali');
  });
  it('data rusak dari penyimpanan tidak membuat game macet', () => {
    const p = parseProgress({ credits: -5, owned: ['bukan-senjata', 'gada'], loadout: { primary: 'xx' }, crates: 'banyak' });
    expect(p.credits).toBe(0);
    expect(p.owned).not.toContain('bukan-senjata');
    expect(WEAPON_IDS).toContain(p.loadout.primary);
    expect(p.crates).toBe(0);
  });
  it('pangkat naik dengan kemenangan bareng teman', () => {
    expect(rankOf(0).label).toBe('Rekrut');
    expect(rankOf(60).label).toBe('Neon');
  });
});

const start = (m: Match) => m.tick(PVP.countdownMs);
const T0 = PVP.countdownMs + PVP.spawnProtectMs + 10;

describe('pertandingan: tim, satu nyawa, granat, senjata setara', () => {
  const four = (cfg = {}) =>
    new Match(
      [{ id: 'a', name: 'Ana', team: 0 }, { id: 'b', name: 'Budi', team: 1 }, { id: 'c', name: 'Cici', team: 0 }, { id: 'd', name: 'Dodi', team: 1 }],
      { ...DEFAULT_CONFIG, mode: 'teams', ...cfg },
      0,
    );

  it('mode tim: tidak bisa menembak rekan setim', () => {
    const m = four();
    start(m);
    expect(m.applyHit('a', 'c', 'pistol', false, T0)).toBeNull();
    expect(m.applyHit('a', 'b', 'pistol', false, T0)).not.toBeNull();
  });

  it('mode tim: menang bila total tag tim mencapai target', () => {
    const m = four({ tagsToWin: 2 });
    start(m);
    const kill = (by: string, t: string, at: number) => {
      for (let i = 0; i < 5; i++) m.applyHit(by, t, 'rocket', false, at + i * 1000);
    };
    kill('a', 'b', T0);
    expect(m.phase).toBe('playing');
    kill('c', 'd', T0 + 10_000);
    expect(m.phase).toBe('ended');
    const r = m.result();
    expect(r.winTeam).toBe(0);
    expect(r.teamTags).toEqual([2, 0]);
    expect(r.standings.slice(0, 2).every((s) => s.team === 0)).toBe(true);
  });

  it('satu nyawa (bebas): yang tumbang tidak kembali, yang terakhir bertahan juara', () => {
    const m = new Match([{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Budi' }, { id: 'c', name: 'Cici' }], { ...DEFAULT_CONFIG, life: true }, 0);
    start(m);
    for (let i = 0; i < 5; i++) m.applyHit('a', 'b', 'rocket', false, T0 + i * 1000);
    m.tick(T0 + 60_000);
    const s = m.snapshot(T0 + 60_000).players.find((p) => p.id === 'b')!;
    expect(s).toMatchObject({ alive: false, out: true, respawnInMs: 0 });
    expect(m.phase).toBe('playing');
    for (let i = 0; i < 5; i++) m.applyHit('c', 'a', 'rocket', false, T0 + 70_000 + i * 1000);
    expect(m.phase).toBe('ended');
    expect(m.standings().map((p) => p.id)).toEqual(['c', 'a', 'b']);
  });

  it('satu nyawa: perisai pulih lebih cepat', () => {
    const life = new Match([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], { ...DEFAULT_CONFIG, life: true }, 0);
    start(life);
    life.applyHit('a', 'b', 'pistol', false, T0);
    life.tick(T0 + PVP.lifeRegenDelayMs + 1000);
    expect(life.snapshot(0).players[1].shield).toBeGreaterThan(PLAYER.maxShield - pvpDamage('pistol', false));
  });

  it('granat ledak melukai lawan di bidikan; kilat hanya efek; jatah 3 per pertandingan', () => {
    const m = new Match([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], DEFAULT_CONFIG, 0);
    start(m);
    const ev = m.applyGear('a', 'frag', 'b', T0)!;
    expect(ev[0]).toEqual({ kind: 'gear', by: 'a', gear: 'frag' });
    expect(ev[1]).toMatchObject({ kind: 'hit', target: 'b', dmg: GEAR.frag.pvp, weapon: 'frag' });
    expect(m.applyGear('a', 'flash', null, T0 + 5000)).toEqual([{ kind: 'gear', by: 'a', gear: 'flash' }]);
    expect(m.applyGear('a', 'smoke', null, T0 + 5100)).toBeNull(); // masih jeda
    expect(m.applyGear('a', 'smoke', null, T0 + 10_000)).not.toBeNull();
    expect(m.applyGear('a', 'frag', null, T0 + 20_000)).toBeNull(); // jatah habis
  });

  it('senjata setara: senjata selain senjata dasar ditolak', () => {
    const m = new Match([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }], { ...DEFAULT_CONFIG, even: true }, 0);
    start(m);
    expect(m.applyHit('a', 'b', 'rajawali', false, T0)).toBeNull();
    expect(m.applyHit('a', 'b', EVEN_LOADOUT.primary, false, T0)).not.toBeNull();
    expect(m.applyGear('a', 'flash', null, T0)).toBeNull();
  });

  it('format ringkas membawa granat dan status keluar', () => {
    const enc = new SnapEncoder(['a', 'b']), dec = new SnapDecoder(['a', 'b']);
    const snap = {
      phase: 'playing' as const, startsInMs: 0, remainingMs: 1000,
      players: [
        { id: 'a', hp: 100, shield: 50, tags: 1, downs: 0, alive: true, out: false, respawnInMs: 0, protectedMs: 0, heading: null },
        { id: 'b', hp: 0, shield: 0, tags: 0, downs: 1, alive: false, out: true, respawnInMs: 0, protectedMs: 0, heading: null },
      ],
    };
    const msg = enc.encode(snap, [{ kind: 'gear', by: 'a', gear: 'smoke' }, { kind: 'tag', by: 'a', target: 'b', weapon: 'frag' }], 0)!;
    const r = dec.apply(JSON.parse(JSON.stringify(msg)), 0);
    expect(r.events).toEqual([{ kind: 'gear', by: 'a', gear: 'smoke' }, { kind: 'tag', by: 'a', target: 'b', weapon: 'frag' }]);
    expect(r.snap.players[1]).toMatchObject({ alive: false, out: true });
  });

  it('pesan klien baru diperiksa', () => {
    expect(parseClientMsg({ t: 'gear', gear: 'flash', target: null })).toEqual({ t: 'gear', gear: 'flash', target: null });
    expect(parseClientMsg({ t: 'gear', gear: 'nuklir', target: null })).toBeNull();
    expect(parseClientMsg({ t: 'team', team: 2 })).toBeNull();
    expect(parseClientMsg({ t: 'hit', target: 'x', weapon: 'gada', head: false })).toMatchObject({ weapon: 'gada' });
    expect(parseClientMsg({ t: 'hit', target: 'x', weapon: 'frag', head: false })).toBeNull();
  });
});
