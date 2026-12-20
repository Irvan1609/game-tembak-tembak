// MURNI: aturan pertandingan (bebas atau tim, tag atau satu nyawa), dijalankan hanya di HP host.
// Klien hanya melapor "aku mengenai X dengan senjata Y"; host yang memvalidasi dan menghitung.
import { EVEN_LOADOUT, GEAR, PLAYER, WEAPONS, type GearId, type WeaponId } from '../data/balance';
import type { Arm, MatchConfig, MatchEvent, MatchPhase, MatchResult, MatchSnap, PlayerSnap, Standing, Team } from './protocol';

/** Damage antar pemain per senjata, lebih kecil dari damage ke drone supaya duel tidak selesai sekejap. */
export const pvpDamage = (w: Arm, head: boolean) => (w === 'frag' ? GEAR.frag.pvp : head ? WEAPONS[w].pvp.head : WEAPONS[w].pvp.body);

export const PVP = {
  countdownMs: 3000,
  respawnMs: 5000,
  spawnProtectMs: 2000,
  /** Toleransi laju tembak: laporan kena yang lebih rapat dari ini ditolak. */
  rateSlack: 0.75,
  /** Satu nyawa: perisai pulih lebih cepat, supaya duel panjang tetap seru. */
  lifeRegenDelayMs: 2500,
  lifeRegenMult: 2,
};

export const DEFAULT_CONFIG: MatchConfig = { tagsToWin: 10, durationMs: 5 * 60_000, mode: 'ffa', life: false, even: false };

interface P {
  id: string;
  name: string;
  team: Team;
  hp: number;
  shield: number;
  tags: number;
  downs: number;
  deadUntil: number; // 0 = hidup
  out: boolean;
  outAt: number;
  protectUntil: number;
  lastHurt: number;
  lastHit: Record<string, number>;
  gearUsed: number;
  gearReadyAt: number;
  heading: number | null;
}

export class Match {
  phase: MatchPhase = 'countdown';
  readonly players = new Map<string, P>();
  private startsAt: number;
  private endsAt: number;
  private lastTick: number;

  constructor(players: { id: string; name: string; team?: Team }[], readonly config: MatchConfig, now: number) {
    for (const p of players) this.players.set(p.id, fresh(p.id, p.name, config.mode === 'teams' ? p.team ?? 0 : 0, now));
    this.startsAt = now + PVP.countdownMs;
    this.endsAt = this.startsAt + config.durationMs;
    this.lastTick = now;
  }

  get teams() {
    return this.config.mode === 'teams';
  }

  /** Lawan = bukan diri sendiri dan, di mode tim, bukan rekan setim. */
  private foes(a: P, b: P) {
    return a.id !== b.id && (!this.teams || a.team !== b.team);
  }

  /** Laporan kena dari penembak. null = ditolak (curang, terlambat, atau target tidak sah). */
  applyHit(shooterId: string, targetId: string, weapon: WeaponId, head: boolean, now: number): MatchEvent[] | null {
    if (this.phase !== 'playing') return null;
    const s = this.players.get(shooterId), t = this.players.get(targetId);
    if (!s || !t || !this.foes(s, t) || s.deadUntil || t.deadUntil) return null;
    if (this.config.even && weapon !== EVEN_LOADOUT.primary && weapon !== EVEN_LOADOUT.secondary) return null;
    const def = WEAPONS[weapon];
    // senapan tabur: banyak butir dalam satu tembakan, tetap satu laporan per tembakan
    const minGap = (1000 / def.fireRate) * PVP.rateSlack * (def.fireMode === 'burst' ? 0.25 : 1);
    if (now - (s.lastHit[weapon] ?? -Infinity) < minGap) return null;
    s.lastHit[weapon] = now;
    if (now < t.protectUntil) return [];
    return this.damage(s, t, weapon, head, now);
  }

  /** Granat. Ledak: damage ke orang di bidikan pelempar. Kilat/asap: hanya efek di layar semua orang. */
  applyGear(byId: string, gear: GearId, targetId: string | null, now: number): MatchEvent[] | null {
    if (this.phase !== 'playing') return null;
    const s = this.players.get(byId);
    if (!s || s.deadUntil) return null;
    if (this.config.even && gear !== EVEN_LOADOUT.gear) return null;
    const g = GEAR[gear];
    if (s.gearUsed >= g.perGame || now < s.gearReadyAt) return null;
    s.gearUsed++;
    s.gearReadyAt = now + g.cooldownMs * PVP.rateSlack;
    const ev: MatchEvent[] = [{ kind: 'gear', by: s.id, gear }];
    const t = targetId ? this.players.get(targetId) : undefined;
    if (gear === 'frag' && t && this.foes(s, t) && !t.deadUntil && now >= t.protectUntil) ev.push(...this.damage(s, t, 'frag', false, now));
    return ev;
  }

  private damage(s: P, t: P, weapon: Arm, head: boolean, now: number): MatchEvent[] {
    const dmg = pvpDamage(weapon, head);
    const hadShield = t.shield > 0;
    const absorbed = Math.min(t.shield, dmg);
    t.shield -= absorbed;
    t.hp = Math.max(0, t.hp - (dmg - absorbed));
    t.lastHurt = now;
    const ev: MatchEvent[] = [{ kind: 'hit', by: s.id, target: t.id, dmg, weapon, head, shieldBroke: hadShield && t.shield <= 0 }];
    if (t.hp <= 0) {
      t.downs++;
      s.tags++;
      if (this.config.life) {
        t.out = true;
        t.outAt = now;
        t.deadUntil = Infinity;
      } else t.deadUntil = now + PVP.respawnMs;
      ev.push({ kind: 'tag', by: s.id, target: t.id, weapon });
      this.checkEnd();
    }
    return ev;
  }

  private teamTags(): [number, number] {
    const t: [number, number] = [0, 0];
    for (const p of this.players.values()) t[p.team] += p.tags;
    return t;
  }

  /** Pertandingan selesai bila target tag tercapai, atau (satu nyawa) tinggal satu pihak yang bertahan. */
  private checkEnd() {
    const ps = [...this.players.values()];
    if (this.config.life) {
      const alive = ps.filter((p) => !p.out);
      const sides = new Set(alive.map((p) => (this.teams ? p.team : p.id)));
      if (sides.size <= 1) this.phase = 'ended';
      return;
    }
    if (this.teams ? Math.max(...this.teamTags()) >= this.config.tagsToWin : ps.some((p) => p.tags >= this.config.tagsToWin))
      this.phase = 'ended';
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
    const life = this.config.life;
    const delay = life ? PVP.lifeRegenDelayMs : PLAYER.shieldRegenDelayMs;
    const rate = PLAYER.shieldRegenPerSec * (life ? PVP.lifeRegenMult : 1);
    for (const p of this.players.values()) {
      if (p.deadUntil) {
        if (!p.out && now >= p.deadUntil) {
          Object.assign(p, { hp: PLAYER.maxHp, shield: PLAYER.maxShield, deadUntil: 0, protectUntil: now + PVP.spawnProtectMs });
          ev.push({ kind: 'respawn', id: p.id });
        }
        continue;
      }
      if (now - p.lastHurt >= delay && p.shield < PLAYER.maxShield) p.shield = Math.min(PLAYER.maxShield, p.shield + rate * dt);
    }
    if (now >= this.endsAt) this.phase = 'ended';
    return ev;
  }

  /** Arah kompas terbaru pemain, diteruskan ke semua HP lewat snapshot. */
  setHeading(id: string, h: number | null) {
    const p = this.players.get(id);
    if (p) p.heading = h === null ? null : Math.round(h * 10) / 10;
  }

  /** Pemain keluar di tengah pertandingan. Kalau tinggal satu pihak, pertandingan selesai. */
  remove(id: string): MatchEvent[] {
    if (!this.players.delete(id)) return [];
    const sides = new Set([...this.players.values()].map((p) => (this.teams ? p.team : p.id)));
    if ((this.players.size < 2 || sides.size < 2) && this.phase !== 'ended') this.phase = 'ended';
    else if (this.phase === 'playing') this.checkEnd();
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
      out: p.out,
      respawnInMs: p.deadUntil && !p.out ? Math.max(0, p.deadUntil - now) : 0,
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

  /**
   * Urutan akhir. Satu nyawa: yang bertahan dulu, lalu yang paling lama bertahan.
   * Lalu tag terbanyak, paling jarang tumbang, nama. Mode tim: anggota tim pemenang di atas.
   */
  result(): MatchResult {
    const teamTags = this.teamTags();
    let winTeam: Team | null = null;
    if (this.teams) {
      const alive: [number, number] = [0, 0];
      for (const p of this.players.values()) if (!p.out) alive[p.team]++;
      const score = this.config.life ? [alive[0] * 1000 + teamTags[0], alive[1] * 1000 + teamTags[1]] : teamTags;
      winTeam = score[0] === score[1] ? null : score[0] > score[1] ? 0 : 1;
    }
    const standings: Standing[] = [...this.players.values()]
      .sort((p, q) =>
        (winTeam !== null ? +(q.team === winTeam) - +(p.team === winTeam) : 0) ||
        (this.config.life ? +p.out - +q.out || (p.out && q.out ? q.outAt - p.outAt : 0) : 0) ||
        q.tags - p.tags || p.downs - q.downs || p.name.localeCompare(q.name))
      .map((p) => ({ id: p.id, name: p.name, tags: p.tags, downs: p.downs, team: p.team, survived: !p.out }));
    return { standings, winTeam, teamTags };
  }

  standings(): Standing[] {
    return this.result().standings;
  }
}

function fresh(id: string, name: string, team: Team, now: number): P {
  return {
    id, name, team, hp: PLAYER.maxHp, shield: PLAYER.maxShield, tags: 0, downs: 0, deadUntil: 0, out: false, outAt: 0,
    protectUntil: 0, lastHurt: now, lastHit: {}, gearUsed: 0, gearReadyAt: 0, heading: null,
  };
}
