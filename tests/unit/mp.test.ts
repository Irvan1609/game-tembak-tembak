import { describe, expect, it, vi } from 'vitest';
import { Match, PVP, PVP_DAMAGE } from '../../src/mp/match';
import { labToHex, matchSignature, rgbToLab, signatureFromPixels, similarPairs, sigDistance } from '../../src/mp/color-sig';
import { newRoomCode, normalizeRoomCode } from '../../src/mp/room-code';
import { cleanName, parseClientMsg } from '../../src/mp/protocol';
import { MpSession } from '../../src/mp/session';
import { TransportFailure, type Transport, type TransportFactory } from '../../src/mp/transport';
import { PLAYER } from '../../src/data/balance';

const cfg = { tagsToWin: 2, durationMs: 60_000 };
const two = () => new Match([{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Budi' }], cfg, 0);
const go = (m: Match) => { m.tick(PVP.countdownMs); return PVP.countdownMs + PVP.spawnProtectMs; };

describe('Match', () => {
  it('menolak tembakan saat hitung mundur dan selama perlindungan spawn', () => {
    const m = two();
    expect(m.applyHit('a', 'b', 'pistol', false, 100)).toBeNull();
    m.tick(PVP.countdownMs);
    expect(m.phase).toBe('playing');
    expect(m.applyHit('a', 'b', 'pistol', false, PVP.countdownMs + 100)).toEqual([]);
    expect(m.players.get('b')!.hp).toBe(PLAYER.maxHp);
  });

  it('perisai menyerap dulu, lalu darah; tag saat darah habis', () => {
    const m = two();
    let t = go(m);
    const per = PVP_DAMAGE.rocket.body;
    let ev = m.applyHit('a', 'b', 'rocket', false, t)!;
    expect(ev[0]).toMatchObject({ kind: 'hit', dmg: per, shieldBroke: true });
    const b = m.players.get('b')!;
    expect(b.shield).toBe(0);
    expect(b.hp).toBe(PLAYER.maxHp - (per - PLAYER.maxShield));
    t += 2000;
    m.applyHit('a', 'b', 'rocket', false, t);
    t += 2000;
    ev = m.applyHit('a', 'b', 'rocket', false, t)!;
    expect(ev.map((e) => e.kind)).toEqual(['hit', 'tag']);
    expect(m.players.get('a')!.tags).toBe(1);
    expect(b.downs).toBe(1);
    // target yang tumbang tidak bisa ditembak lagi, dan tidak bisa menembak
    expect(m.applyHit('a', 'b', 'pistol', false, t + 500)).toBeNull();
    expect(m.applyHit('b', 'a', 'pistol', false, t + 500)).toBeNull();
  });

  it('respawn setelah jeda dengan darah dan perisai penuh', () => {
    const m = two();
    let t = go(m);
    for (let i = 0; i < 3; i++, t += 2000) m.applyHit('a', 'b', 'rocket', false, t);
    expect(m.snapshot(t).players.find((p) => p.id === 'b')!.alive).toBe(false);
    const ev = m.tick(t + PVP.respawnMs);
    expect(ev).toContainEqual({ kind: 'respawn', id: 'b' });
    const b = m.snapshot(t + PVP.respawnMs).players.find((p) => p.id === 'b')!;
    expect(b).toMatchObject({ alive: true, hp: PLAYER.maxHp, shield: PLAYER.maxShield });
  });

  it('menolak laporan yang lebih cepat dari laju tembak senjata', () => {
    const m = two();
    const t = go(m);
    expect(m.applyHit('a', 'b', 'pistol', false, t)).not.toBeNull();
    expect(m.applyHit('a', 'b', 'pistol', false, t + 50)).toBeNull();
    expect(m.applyHit('a', 'b', 'pistol', false, t + 250)).not.toBeNull();
    expect(m.applyHit('a', 'a', 'pistol', false, t + 1000)).toBeNull();
    expect(m.applyHit('a', 'zz', 'pistol', false, t + 1000)).toBeNull();
  });

  it('tembakan kepala lebih sakit', () => {
    const m = two();
    const t = go(m);
    const ev = m.applyHit('a', 'b', 'pistol', true, t)!;
    expect(ev[0]).toMatchObject({ dmg: PVP_DAMAGE.pistol.head, head: true });
  });

  it('selesai saat target tag tercapai, waktu habis, atau tinggal satu pemain', () => {
    const m = two();
    let t = go(m);
    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < 3; i++, t += 2000) m.applyHit('a', 'b', 'rocket', false, t);
      m.tick(t + PVP.respawnMs); // respawn, lalu tunggu perlindungan spawn habis
      t += PVP.respawnMs + PVP.spawnProtectMs;
    }
    expect(m.phase).toBe('ended');
    expect(m.standings()[0]).toMatchObject({ id: 'a', tags: 2, downs: 0 });

    const m2 = two();
    m2.tick(PVP.countdownMs);
    m2.tick(PVP.countdownMs + cfg.durationMs);
    expect(m2.phase).toBe('ended');

    const m3 = two();
    m3.tick(PVP.countdownMs);
    expect(m3.remove('b')).toEqual([{ kind: 'left', id: 'b' }]);
    expect(m3.phase).toBe('ended');
  });

  it('perisai pulih setelah tidak terkena beberapa saat', () => {
    const m = two();
    let t = go(m);
    m.applyHit('a', 'b', 'pistol', false, t);
    const b = m.players.get('b')!;
    expect(b.shield).toBe(PLAYER.maxShield - PVP_DAMAGE.pistol.body);
    for (t += 100; t < 3000 + PVP.countdownMs + PVP.spawnProtectMs + PLAYER.shieldRegenDelayMs + 3000; t += 100) m.tick(t);
    expect(b.shield).toBe(PLAYER.maxShield);
  });
});

describe('tanda warna baju', () => {
  it('rgbToLab cocok dengan nilai rujukan dan bolak-balik ke hex', () => {
    const w = rgbToLab(255, 255, 255);
    expect(w.L).toBeCloseTo(100, 0);
    const r = rgbToLab(255, 0, 0);
    expect(r.L).toBeCloseTo(53.2, 0);
    expect(r.a).toBeCloseTo(80.1, 0);
    expect(labToHex(rgbToLab(40, 80, 190))).toBe('#2850be');
  });

  it('median dari piksel mengabaikan noda kecil', () => {
    const px: number[] = [];
    for (let i = 0; i < 90; i++) px.push(200, 40, 45, 255);
    for (let i = 0; i < 10; i++) px.push(255, 255, 255, 255); // logo putih
    const s = signatureFromPixels(px)!;
    expect(sigDistance(s, rgbToLab(200, 40, 45))).toBeLessThan(1);
  });

  it('mencocokkan baju ke pemain, menolak yang jauh atau ambigu', () => {
    const red = rgbToLab(200, 40, 45), blue = rgbToLab(40, 80, 190), green = rgbToLab(45, 150, 70);
    const cands = [{ id: 'r', sig: red }, { id: 'b', sig: blue }, { id: 'g', sig: green }];
    // merah agak gelap karena cahaya ruangan → tetap merah
    expect(matchSignature(rgbToLab(160, 35, 40), cands)).toMatchObject({ kind: 'match', id: 'r' });
    expect(matchSignature(rgbToLab(240, 230, 60), cands).kind).toBe('none');
    expect(matchSignature(rgbToLab(200, 40, 45), [{ id: 'r', sig: red }, { id: 'r2', sig: rgbToLab(205, 45, 50) }]).kind).toBe('ambiguous');
    // satu lawan: tidak perlu warna
    expect(matchSignature(null, [{ id: 'x', sig: null }])).toMatchObject({ kind: 'match', id: 'x' });
  });

  it('memperingatkan pasangan warna yang terlalu mirip', () => {
    expect(similarPairs([{ id: 'a', sig: rgbToLab(200, 40, 45) }, { id: 'b', sig: rgbToLab(205, 45, 48) }, { id: 'c', sig: rgbToLab(40, 80, 190) }])).toEqual([['a', 'b']]);
  });
});

describe('kode room dan validasi pesan', () => {
  it('kode 4 huruf tanpa huruf yang mudah tertukar', () => {
    for (let i = 0; i < 200; i++) expect(newRoomCode()).toMatch(/^[A-HJKMNP-Z]{4}$/);
    expect(normalizeRoomCode(' qw er ')).toBe('QWER');
    expect(normalizeRoomCode('ABC')).toBeNull();
    expect(normalizeRoomCode('ABIO')).toBeNull();
  });

  it('pesan rusak dari jaringan ditolak, nama dibersihkan', () => {
    expect(parseClientMsg({ t: 'hit', target: 'x', weapon: 'laser' })).toBeNull();
    expect(parseClientMsg('hello')).toBeNull();
    expect(parseClientMsg({ t: 'hello', v: 1, name: 'A\u0000'.repeat(3), sig: { L: 'x' } })).toEqual({ t: 'hello', v: 1, name: 'AAA', sig: null });
    expect(cleanName('   ')).toBe('Pemain');
    expect([...cleanName('🙂'.repeat(20))].length).toBe(14);
  });
});

// ---------------------------------------------------------------- sesi lewat transport di memori
function memoryNet() {
  const rooms = new Map<string, { host: Mem; clients: Map<string, Mem> }>();
  let n = 0;
  class Mem implements Transport {
    msg: (from: string, m: unknown) => void = () => {};
    peer: (id: string, j: boolean) => void = () => {};
    closeCb: (r: string) => void = () => {};
    constructor(readonly selfId: string, readonly isHost: boolean, readonly code: string) {}
    send(to: string, m: unknown) {
      const r = rooms.get(this.code)!;
      const copy = JSON.parse(JSON.stringify(m));
      queueMicrotask(() => {
        if (!this.isHost) r.host.msg(this.selfId, copy);
        else if (to === '*') r.clients.forEach((c) => c.msg(this.selfId, copy));
        else r.clients.get(to)?.msg(this.selfId, copy);
      });
    }
    onMessage(cb: (from: string, m: unknown) => void) { this.msg = cb; }
    onPeer(cb: (id: string, j: boolean) => void) { this.peer = cb; }
    onClose(cb: (r: string) => void) { this.closeCb = cb; }
    close() {
      const r = rooms.get(this.code);
      if (!r) return;
      if (this.isHost) { rooms.delete(this.code); r.clients.forEach((c) => c.closeCb('host-left')); }
      else { r.clients.delete(this.selfId); r.host.peer(this.selfId, false); }
    }
  }
  const f: TransportFactory = {
    async host(code) {
      if (rooms.has(code)) throw new TransportFailure('taken');
      const h = new Mem(`h${n++}`, true, code);
      rooms.set(code, { host: h, clients: new Map() });
      return h;
    },
    async join(code) {
      const r = rooms.get(code);
      if (!r) throw new TransportFailure('not-found');
      const c = new Mem(`c${n++}`, false, code);
      r.clients.set(c.selfId, c);
      r.host.peer(c.selfId, true);
      return c;
    },
  };
  return f;
}

const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

describe('MpSession', () => {
  it('host membuat room, klien bergabung, siap, main, tag, selesai', async () => {
    vi.useFakeTimers();
    const net = memoryNet();
    const codes = ['TAKE', 'TAKE', 'ROOM'];
    await net.host('TAKE');
    const host = await MpSession.host(net, { name: 'Ana', sig: null }, () => codes.shift()!);
    expect(host.code).toBe('ROOM'); // kode yang terpakai dilewati
    const hostLobby = vi.fn(), hostEnd = vi.fn();
    host.listen({ lobby: hostLobby, end: hostEnd });
    const cli = await MpSession.join(net, 'ROOM', { name: 'Budi', sig: null });
    const cliStart = vi.fn(), cliEvents = vi.fn(), cliState = vi.fn();
    cli.listen({ start: cliStart, events: cliEvents, state: cliState });
    await flush();
    expect(hostLobby.mock.lastCall![0].map((p: { name: string }) => p.name)).toEqual(['Ana', 'Budi']);
    expect(host.canStart()).toBe(false);
    host.setReady(true);
    cli.setReady(true);
    await flush();
    host.setConfig({ tagsToWin: 1 });
    expect(host.canStart()).toBe(true);
    expect(host.start()).toBe(true);
    await flush();
    expect(cliStart).toHaveBeenCalledWith({ tagsToWin: 1, durationMs: 300_000 }, { [host.selfId]: 'Ana', [cli.selfId]: 'Budi' });

    // hitung mundur + perlindungan spawn
    await vi.advanceTimersByTimeAsync(PVP.countdownMs + PVP.spawnProtectMs + 200);
    for (let i = 0; i < 3; i++) {
      cli.reportHit(host.selfId, 'rocket', false);
      await vi.advanceTimersByTimeAsync(1500);
    }
    const kinds = cliEvents.mock.calls.flatMap((c) => c[0].map((e: { kind: string }) => e.kind));
    expect(kinds).toContain('go');
    expect(kinds).toContain('tag');
    expect(hostEnd).toHaveBeenCalled();
    expect(hostEnd.mock.lastCall![0][0]).toMatchObject({ name: 'Budi', tags: 1 });
    expect(cliState).toHaveBeenCalled();
    host.leave();
    cli.leave();
    vi.useRealTimers();
  });

  it('klien diberi tahu saat host keluar, dan ditolak saat pertandingan berjalan', async () => {
    vi.useFakeTimers();
    const net = memoryNet();
    const host = await MpSession.host(net, { name: 'H', sig: null }, () => 'ABCD');
    host.listen({});
    const a = await MpSession.join(net, 'ABCD', { name: 'A', sig: null });
    a.listen({});
    await flush();
    host.setReady(true); a.setReady(true);
    await flush();
    host.start();
    const late = await MpSession.join(net, 'ABCD', { name: 'Telat', sig: null });
    const lateClosed = vi.fn();
    late.listen({ closed: lateClosed });
    await flush();
    expect(lateClosed).toHaveBeenCalledWith('rejected-started');
    const aClosed = vi.fn();
    a.listen({ closed: aClosed });
    host.leave();
    expect(aClosed).toHaveBeenCalledWith('host-left');
    vi.useRealTimers();
  });
});
