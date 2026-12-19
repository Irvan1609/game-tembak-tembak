// Ukur data yang dikirim host: 6 pemain, 60 detik bertanding, kompas tiap HP terus bergerak,
// satu tembakan kena tiap detik. Angka dicetak supaya perubahan bisa dibandingkan.
import { describe, expect, it, vi } from 'vitest';
import { MpSession } from '../../src/mp/session';
import { PVP } from '../../src/mp/match';
import { memoryNet } from './memory-net';

export async function simulate() {
  vi.useFakeTimers();
  const net = memoryNet();
  const host = await MpSession.host(net, { name: 'Host', sig: { L: 50, a: 60, b: 40 } }, () => 'BWTS');
  host.listen({});
  const cls: MpSession[] = [];
  for (let i = 0; i < 5; i++) {
    const c = await MpSession.join(net, 'BWTS', { name: `P${i}`, sig: { L: 40 + i, a: i * 10, b: -i * 10 } });
    c.listen({});
    cls.push(c);
  }
  await vi.advanceTimersByTimeAsync(50);
  for (const s of [host, ...cls]) s.setReady(true, true);
  await vi.advanceTimersByTimeAsync(50);
  host.setConfig({ tagsToWin: 999 });
  host.start();
  await vi.advanceTimersByTimeAsync(PVP.countdownMs + PVP.spawnProtectMs);
  const before = { ...net.stats };
  const all = [host, ...cls];
  for (let t = 0; t < 60_000; t += 250) {
    all.forEach((s, i) => s.setHeading((i * 60 + t / 50) % 360)); // ~5°/detik
    if (t % 1000 === 0) cls[(t / 1000) % 5].reportHit(all[(t / 1000 + 2) % 6].selfId, 'smg', false);
    await vi.advanceTimersByTimeAsync(250);
  }
  const hostBytes = net.stats.hostBytes - before.hostBytes;
  const clientBytes = (net.stats.clientBytes - before.clientBytes) / 5;
  all.forEach((s) => s.leave());
  vi.useRealTimers();
  return { hostKBps: hostBytes / 60 / 1024, clientUpKBps: clientBytes / 60 / 1024, hostMsgsPerSec: (net.stats.hostMsgs - before.hostMsgs) / 60 };
}

describe('pemakaian data host', () => {
  it('6 pemain, 60 detik', async () => {
    const r = await simulate();
    console.log(`host kirim ${r.hostKBps.toFixed(2)} KB/s (${r.hostMsgsPerSec.toFixed(1)} pesan/s), tiap klien kirim ${r.clientUpKBps.toFixed(2)} KB/s`);
    // sebelum format ringkas: 19,3 KB/s. Batas ini menjaga supaya tidak membengkak lagi.
    expect(r.hostKBps).toBeLessThan(3.5);
  });
});
