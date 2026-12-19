// MURNI: aturan pertandingan Free For All, dijalankan hanya di HP host.
// Klien hanya melapor "aku mengenai X dengan senjata Y"; host yang memvalidasi dan menghitung.
import { PLAYER, WEAPONS, type WeaponClass } from '../data/balance';
import type { MatchConfig, MatchEvent, MatchPhase, MatchSnap, PlayerSnap, Standing } from './protocol';

/** Damage antar pemain, lebih kecil dari damage ke drone supaya satu duel tidak selesai dalam sekejap. */
export const PVP_DAMAGE: Record<WeaponClass, { body: number; head: number }> = {
  pistol: { body: 20, head: 30 },
  smg: { body: 7, head: 10 },
  rocket: { body: 60, head: 60 },
};

export const PVP = {
  countdownMs: 3000,
  respawnMs: 5000,
  spawnProtectMs: 2000,
  /** Toleransi laju tembak: laporan kena yang lebih rapat dari ini ditolak. */
  rateSlack: 0.75,
};

export const DEFAULT_CONFIG: MatchConfig = { tagsToWin: 10, durationMs: 5 * 60_000 };

interface P {
  id: string;
  name: string;
  hp: number;
  shield: number;
  tags: number;
  downs: number;
  deadUntil: number; // 0 = hidup
  protectUntil: number;
  lastHurt: number;
  lastHit: Record<WeaponClass, number>;
  heading: number | null;
}

export class Match {
  phase: MatchPhase = 'countdown';
  readonly players = new Map<string, P>();
  private startsAt: number;
  private endsAt: number;
  private lastTick: number;

  constructor(players: { id: string; name: string }[], readonly config: MatchConfig, now: number) {
    for (const p of players) this.players.set(p.id, fresh(p.id, p.name, now));
    this.startsAt = now + PVP.countdownMs;
    this.endsAt = this.startsAt + config.durationMs;
    this.lastTick = now;
  }

  /** Laporan kena dari penembak. null = ditolak (curang, terlambat, atau target tidak sah). */
  applyHit(shooterId: string, targetId: string, weapon: WeaponClass, head: boolean, now: number): MatchEvent[] | null {
    if (this.phase !== 'playing' || shooterId === targetId) return null;
    const s = this.players.get(shooterId), t = this.players.get(targetId);
    if (!s || !t || s.deadUntil || t.deadUntil) return null;
    const minGap = (1000 / WEAPONS[weapon].fireRate) * PVP.rateSlack;
    if (now - s.lastHit[weapon] < minGap) return null;
    s.lastHit[weapon] = now;
    if (now < t.protectUntil) return [];

    const dmg = head ? PVP_DAMAGE[weapon].head : PVP_DAMAGE[weapon].body;
    const hadShield = t.shield > 0;
    const absorbed = Math.min(t.shield, dmg);
    t.shield -= absorbed;
    t.hp = Math.max(0, t.hp - (dmg - absorbed));
    t.lastHurt = now;
    const ev: MatchEvent[] = [{ kind: 'hit', by: s.id, target: t.id, dmg, weapon, head, shieldBroke: hadShield && t.shield <= 0 }];
    if (t.hp <= 0) {
      t.deadUntil = now + PVP.respawnMs;
      t.downs++;
      s.tags++;
      ev.push({ kind: 'tag', by: s.id, target: t.id, weapon });
      if (s.tags >= this.config.tagsToWin) this.phase = 'ended';
    }
    return ev;
  }

  /** Jalankan waktu: hitung mundur, isi ulang perisai, respawn, batas waktu. */
  tick(now: number): MatchEvent[] {
    const ev: MatchEvent[] = [];
    const dt = Math.max(0, now - this.lastTick) / 1000;
    this.lastTick = now;
    if (this.phase === 'countdown' && now >= this.startsAt) {
      this.phase = 'playing';
      for (const p of this.players.values()) p.protectUntil = now + PVP.spawnProtectMs;
      ev.push({ kind: 'go' });
    }
    if (this.phase !== 'playing') return ev;
    for (const p of this.players.values()) {
      if (p.deadUntil) {
        if (now >= p.deadUntil) {
          Object.assign(p, { hp: PLAYER.maxHp, shield: PLAYER.maxShield, deadUntil: 0, protectUntil: now + PVP.spawnProtectMs });
          ev.push({ kind: 'respawn', id: p.id });
        }
        continue;
      }
      if (now - p.lastHurt >= PLAYER.shieldRegenDelayMs && p.shield < PLAYER.maxShield)
        p.shield = Math.min(PLAYER.maxShield, p.shield + PLAYER.shieldRegenPerSec * dt);
    }
    if (now >= this.endsAt) this.phase = 'ended';
    return ev;
  }

  /** Arah kompas terbaru pemain, diteruskan ke semua HP lewat snapshot. */
  setHeading(id: string, h: number | null) {
    const p = this.players.get(id);
    if (p) p.heading = h === null ? null : Math.round(h * 10) / 10;
  }

  /** Pemain keluar di tengah pertandingan. Kalau tinggal satu, pertandingan selesai. */
  remove(id: string): MatchEvent[] {
    if (!this.players.delete(id)) return [];
    if (this.players.size < 2 && this.phase !== 'ended') this.phase = 'ended';
    return [{ kind: 'left', id }];
  }

  snapshot(now: number): MatchSnap {
    const players: PlayerSnap[] = [...this.players.values()].map((p) => ({
      id: p.id,
      hp: Math.round(p.hp),
      shield: Math.round(p.shield),
      tags: p.tags,
      downs: p.downs,
      alive: !p.deadUntil,
      respawnInMs: p.deadUntil ? Math.max(0, p.deadUntil - now) : 0,
      protectedMs: Math.max(0, p.protectUntil - now),
      heading: p.heading,
    }));
    return {
      phase: this.phase,
      startsInMs: Math.max(0, this.startsAt - now),
      remainingMs: this.phase === 'countdown' ? this.config.durationMs : Math.max(0, this.endsAt - now),
      players,
    };
  }

  /** Urutan akhir: tag terbanyak, lalu paling jarang tumbang, lalu nama. */
  standings(): Standing[] {
    return [...this.players.values()]
      .map((p) => ({ id: p.id, name: p.name, tags: p.tags, downs: p.downs }))
      .sort((p, q) => q.tags - p.tags || p.downs - q.downs || p.name.localeCompare(q.name));
  }
}

function fresh(id: string, name: string, now: number): P {
  return {
    id, name, hp: PLAYER.maxHp, shield: PLAYER.maxShield, tags: 0, downs: 0, deadUntil: 0, protectUntil: 0,
    lastHurt: now, lastHit: { pistol: -Infinity, smg: -Infinity, rocket: -Infinity }, heading: null,
  };
}
