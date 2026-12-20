// Efek suara sintetis dengan Web Audio API. Tanpa file audio: semua suara dibuat dari
// osilator + noise + filter + envelope, jadi tidak ada aset berlisensi dan ukurannya nol.
//
// Rantai: suara -> (panner) -> sfxBus -> compressor -> master -> destination
// AudioContext dibuat/dilanjutkan pada gestur pertama (aturan autoplay browser).
import type { WeaponClass } from '../data/balance';

export type SfxId =
  | 'pistol' | 'smg' | 'rocket' | 'explosion'
  | 'rifle' | 'marksman' | 'shotgun' | 'lmg'
  | 'throw' | 'flashbang' | 'smokePop' | 'powerup' | 'crate' | 'tagged'
  | 'empty' | 'reload' | 'switch'
  | 'hit' | 'kill' | 'shieldHit' | 'shieldBreak' | 'shieldUp' | 'hurt'
  | 'aim' | 'ui';

const MAX_VOICES = 10;

export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private bus!: GainNode;
  private noise!: AudioBuffer;
  private voices = 0;
  private _volume = 0.8;

  get volume() {
    return this._volume;
  }

  set volume(v: number) {
    this._volume = Math.max(0, Math.min(1, v));
    if (this.ctx) this.master.gain.setTargetAtTime(this._volume, this.ctx.currentTime, 0.02);
  }

  /** Panggil dari handler gestur (pointerdown/click) sebelum suara pertama. */
  async unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx({ latencyHint: 'interactive' });
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 10;
      comp.ratio.value = 6;
      comp.attack.value = 0.002;
      comp.release.value = 0.12;
      this.master = this.ctx.createGain();
      this.master.gain.value = this._volume;
      this.bus = this.ctx.createGain();
      this.bus.connect(comp).connect(this.master).connect(this.ctx.destination);
      this.noise = this.makeNoise(1.5);
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  /** Jeda/lanjutkan seluruh audio (saat game dijeda / app ke background). */
  suspend() {
    return this.ctx?.suspend();
  }

  get ready() {
    return this.ctx?.state === 'running';
  }

  /** pan: -1 kiri .. 1 kanan (posisi drone relatif ke arah pandang). */
  play(id: SfxId, pan = 0) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.voices >= MAX_VOICES && (id === 'smg' || id === 'lmg' || id === 'rifle')) return; // senjata otomatis paling mudah memenuhi voice
    const out = this.out(pan);
    const t = ctx.currentTime + 0.002;
    const jitter = 1 + (Math.random() - 0.5) * 0.08; // variasi pitch kecil agar tidak monoton
    let dur = 0.2;
    switch (id) {
      case 'pistol': dur = this.pistol(out, t, jitter); break;
      case 'smg': dur = this.smg(out, t, jitter); break;
      case 'rocket': dur = this.rocket(out, t); break;
      case 'rifle': dur = this.rifle(out, t, jitter); break;
      case 'marksman': dur = this.marksman(out, t, jitter); break;
      case 'shotgun': dur = this.shotgun(out, t, jitter); break;
      case 'lmg': dur = this.lmg(out, t, jitter); break;
      case 'throw': this.noiseBurst(out, t, { type: 'bandpass', f0: 600, f1: 2400, q: 1.5, gain: 0.35, attack: 0.03, decay: 0.18 }); dur = 0.22; break;
      case 'flashbang': dur = this.flashbang(out, t); break;
      case 'smokePop': this.noiseBurst(out, t, { type: 'lowpass', f0: 2500, f1: 300, q: 0.7, gain: 0.6, attack: 0.005, decay: 0.9 }); dur = 1; break;
      case 'powerup': dur = this.tone(out, t, 'triangle', 520, 520, 0.08, 0.2) && this.tone(out, t + 0.08, 'triangle', 780, 780, 0.08, 0.2) && this.tone(out, t + 0.16, 'triangle', 1040, 1560, 0.2, 0.2) + 0.16; break;
      case 'crate': dur = this.click(out, t, 900, 0.05, 0.4) && this.tone(out, t + 0.05, 'sine', 300, 1600, 0.4, 0.25) + 0.05; break;
      case 'tagged': dur = this.tone(out, t, 'sawtooth', 440, 110, 0.6, 0.22); break;
      case 'explosion': dur = this.explosion(out, t); break;
      case 'empty': dur = this.click(out, t, 2600, 0.025, 0.35); break;
      case 'reload': dur = this.reload(out, t); break;
      case 'switch': dur = this.click(out, t, 1400, 0.03, 0.3) && this.click(out, t + 0.06, 2000, 0.02, 0.25) + 0.06; break;
      case 'hit': dur = this.tone(out, t, 'triangle', 1500 * jitter, 1900, 0.05, 0.25); break;
      case 'kill': dur = this.tone(out, t, 'square', 880, 880, 0.05, 0.12) && this.tone(out, t + 0.06, 'square', 1320, 1320, 0.09, 0.12) + 0.06; break;
      case 'shieldHit': dur = this.shieldHit(out, t); break;
      case 'shieldBreak': dur = this.shieldBreak(out, t); break;
      case 'shieldUp': dur = this.tone(out, t, 'sine', 400, 1200, 0.35, 0.18); break;
      case 'hurt': dur = this.hurt(out, t); break;
      case 'aim': dur = this.tone(out, t, 'sine', 600, 900, 0.06, 0.1); break;
      case 'ui': dur = this.tone(out, t, 'triangle', 1000, 1000, 0.04, 0.12); break;
    }
    this.voices++;
    setTimeout(() => {
      this.voices--;
      out.disconnect();
    }, (dur + 0.1) * 1000);
  }

  /** Suara tembakan untuk kelas senjata. */
  shot(w: WeaponClass, pan = 0) {
    this.play(w, pan);
  }

  // ---------------------------------------------------------------- resep suara

  /** Pistol: letupan noise band-pass + dentum sinus turun + klik mekanis. */
  private pistol(out: AudioNode, t: number, j: number) {
    this.noiseBurst(out, t, { type: 'bandpass', f0: 2200 * j, f1: 900, q: 0.9, gain: 0.9, attack: 0.001, decay: 0.11 });
    this.tone(out, t, 'sine', 170 * j, 55, 0.09, 0.8);
    this.click(out, t, 3500, 0.012, 0.25);
    return 0.13;
  }

  /** SMG: lebih pendek dan tajam, dengan dengung kotak kecil. */
  private smg(out: AudioNode, t: number, j: number) {
    this.noiseBurst(out, t, { type: 'highpass', f0: 1400 * j, f1: 1000, q: 0.7, gain: 0.55, attack: 0.001, decay: 0.05 });
    this.tone(out, t, 'square', 230 * j, 90, 0.035, 0.18);
    return 0.06;
  }

  /** Senapan: di antara pistol dan SMG, sedikit lebih berat. */
  private rifle(out: AudioNode, t: number, j: number) {
    this.noiseBurst(out, t, { type: 'bandpass', f0: 1900 * j, f1: 1100, q: 0.8, gain: 0.7, attack: 0.001, decay: 0.07 });
    this.tone(out, t, 'sine', 140 * j, 60, 0.06, 0.5);
    return 0.09;
  }

  /** Runduk: letupan panjang dengan gema. */
  private marksman(out: AudioNode, t: number, j: number) {
    this.noiseBurst(out, t, { type: 'bandpass', f0: 2600 * j, f1: 700, q: 0.7, gain: 1, attack: 0.001, decay: 0.2 });
    this.tone(out, t, 'sine', 120 * j, 40, 0.22, 0.9);
    this.noiseBurst(out, t + 0.12, { type: 'lowpass', f0: 1200, f1: 400, q: 0.5, gain: 0.25, attack: 0.02, decay: 0.4 });
    return 0.55;
  }

  /** Shotgun: dentum lebar + kokang. */
  private shotgun(out: AudioNode, t: number, j: number) {
    this.noiseBurst(out, t, { type: 'lowpass', f0: 3200 * j, f1: 500, q: 0.6, gain: 1, attack: 0.001, decay: 0.22 });
    this.tone(out, t, 'sine', 110 * j, 35, 0.2, 1);
    this.click(out, t + 0.32, 1800, 0.03, 0.3);
    this.click(out, t + 0.42, 1300, 0.03, 0.3);
    return 0.48;
  }

  /** Senapan mesin: SMG yang lebih rendah dan berat. */
  private lmg(out: AudioNode, t: number, j: number) {
    this.noiseBurst(out, t, { type: 'bandpass', f0: 1200 * j, f1: 700, q: 0.8, gain: 0.6, attack: 0.001, decay: 0.06 });
    this.tone(out, t, 'square', 150 * j, 60, 0.04, 0.2);
    return 0.07;
  }

  /** Granat kilat: dentum + denging tinggi yang memudar. */
  private flashbang(out: AudioNode, t: number) {
    this.noiseBurst(out, t, { type: 'lowpass', f0: 4000, f1: 600, q: 0.6, gain: 0.9, attack: 0.001, decay: 0.3 });
    this.tone(out, t + 0.05, 'sine', 3800, 3700, 1.8, 0.12);
    return 1.9;
  }

  /** Peluncur roket: hentakan rendah + desis yang membuka filter. */
  private rocket(out: AudioNode, t: number) {
    this.tone(out, t, 'sine', 95, 38, 0.32, 0.9);
    this.noiseBurst(out, t, { type: 'lowpass', f0: 500, f1: 3200, q: 1.2, gain: 0.6, attack: 0.02, decay: 0.45 });
    this.noiseBurst(out, t, { type: 'bandpass', f0: 1800, f1: 1200, q: 2, gain: 0.35, attack: 0.001, decay: 0.08 });
    return 0.5;
  }

  /** Ledakan: noise low-pass menutup + sub sinus + distorsi lembut. */
  private explosion(out: AudioNode, t: number) {
    const ctx = this.ctx!;
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.softClip(2.5);
    shaper.connect(out);
    this.noiseBurst(shaper, t, { type: 'lowpass', f0: 1600, f1: 160, q: 0.8, gain: 1, attack: 0.004, decay: 0.95 });
    this.tone(shaper, t, 'sine', 70, 28, 0.7, 1);
    setTimeout(() => shaper.disconnect(), 1300);
    return 1.0;
  }

  private reload(out: AudioNode, t: number) {
    this.click(out, t, 1800, 0.03, 0.35);
    this.noiseBurst(out, t + 0.08, { type: 'bandpass', f0: 3000, f1: 2000, q: 3, gain: 0.25, attack: 0.01, decay: 0.12 });
    this.click(out, t + 0.28, 1200, 0.04, 0.45);
    return 0.34;
  }

  private shieldHit(out: AudioNode, t: number) {
    this.tone(out, t, 'sine', 1800, 600, 0.12, 0.25);
    this.noiseBurst(out, t, { type: 'highpass', f0: 4000, f1: 6000, q: 0.5, gain: 0.2, attack: 0.001, decay: 0.08 });
    return 0.14;
  }

  /** Perisai pecah: nada kaca turun + serpihan noise tinggi. */
  private shieldBreak(out: AudioNode, t: number) {
    for (const [f, d] of [[2400, 0], [1700, 0.04], [1100, 0.09]] as const) this.tone(out, t + d, 'triangle', f, f * 0.4, 0.25, 0.22);
    this.noiseBurst(out, t, { type: 'highpass', f0: 5000, f1: 3000, q: 0.5, gain: 0.35, attack: 0.001, decay: 0.3 });
    return 0.4;
  }

  /** Terkena (darah berkurang): dengung gergaji rendah. */
  private hurt(out: AudioNode, t: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.connect(out);
    this.tone(lp, t, 'sawtooth', 120, 70, 0.18, 0.5);
    setTimeout(() => lp.disconnect(), 400);
    return 0.2;
  }

  // ---------------------------------------------------------------- blok dasar

  private out(pan: number): AudioNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    if (pan !== 0 && 'createStereoPanner' in ctx) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p).connect(this.bus);
    } else {
      g.connect(this.bus);
    }
    return g;
  }

  private tone(out: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, gain: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
    return dur;
  }

  private click(out: AudioNode, t: number, f: number, dur: number, gain: number) {
    this.noiseBurst(out, t, { type: 'bandpass', f0: f, f1: f, q: 4, gain, attack: 0.0005, decay: dur });
    return dur;
  }

  private noiseBurst(
    out: AudioNode,
    t: number,
    o: { type: BiquadFilterType; f0: number; f1: number; q: number; gain: number; attack: number; decay: number },
  ) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const offset = Math.random() * (this.noise.duration - o.attack - o.decay - 0.05);
    const f = ctx.createBiquadFilter();
    f.type = o.type;
    f.Q.value = o.q;
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1 !== o.f0) f.frequency.exponentialRampToValueAtTime(o.f1, t + o.attack + o.decay);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + o.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.attack + o.decay);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.max(0, offset));
    src.stop(t + o.attack + o.decay + 0.02);
  }

  private makeNoise(seconds: number) {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private softClip(k: number) {
    const n = 1024;
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      c[i] = Math.tanh(k * x) / Math.tanh(k);
    }
    return c;
  }
}

export const sfx = new Sfx();
