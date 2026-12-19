// Alur mode bareng teman: menu → (scan baju) → lobby → bertanding → hasil → lobby lagi.
import type { Camera } from '../platform/camera';
import type { Hud } from '../ui/hud';
import type { MuzzleFlash } from '../fx/muzzle-flash';
import type { sfx as Sfx } from '../audio/sfx';
import { keepAwake } from '../platform/lifecycle';
import { cleanName, parseSig, type LobbyPlayer, type MatchConfig, type MatchResult, type Team } from './protocol';
import { DEFAULT_CONFIG } from './match';
import { EVEN_LOADOUT, type Loadout } from '../data/balance';
import { creditsForMatch, grantCrates, type Progress } from '../game/progress';
import { signatureFromPixels, type ColorSig } from './color-sig';
import { MpSession, type Profile, type SessionEvents } from './session';
import { localTransport, TransportFailure, type TransportFactory } from './transport';
import { normalizeRoomCode } from './room-code';
import { loadDetector, type Detector } from './detector';
import { PvpGame } from './pvp';
import { Compass } from './compass';
import { lobbyScreen, mpMenuOverlay, mpMenuScreen, mpResultScreen, scanScreen } from './screens';
import './mp.css';

const PROFILE_KEY = 'kitar/mp';

export interface MpDeps {
  ui: HTMLElement;
  hudHost: HTMLElement;
  hud: Hud;
  flash: MuzzleFlash;
  camera: Camera;
  sfx: typeof Sfx;
  show: (node: HTMLElement) => void;
  openSettings: () => void;
  exit: () => void;
  /** FOV sisi panjang kamera dari pengaturan, untuk menghitung arah orang di gambar. */
  fovDeg: () => number;
  /** Progres lokal (senjata, kredit, peti); disimpan lagi setelah pertandingan. */
  progress: () => Progress;
  saveProgress: () => void;
}

type View = 'menu' | 'scan' | 'lobby' | 'playing' | 'menu-overlay' | 'result';

/** Nama awal yang berbeda-beda, supaya dua pemain yang belum mengisi nama tidak sama-sama "Pemain". */
const defaultName = () => `Pemain ${10 + Math.floor(Math.random() * 90)}`;

function loadProfile(): Profile {
  try {
    const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null');
    return { name: typeof raw?.name === 'string' ? cleanName(raw.name) : defaultName(), sig: parseSig(raw?.sig) };
  } catch {
    return { name: defaultName(), sig: null };
  }
}

/** ?net=local: room lewat BroadcastChannel (tab di satu browser), untuk tes dan coba-coba. */
async function transportFactory(): Promise<TransportFactory> {
  if (new URLSearchParams(location.search).get('net') === 'local') return localTransport;
  return (await import('./peer-transport')).peerTransport;
}

export class MpController {
  private profile = loadProfile();
  private session: MpSession | null = null;
  private pvp: PvpGame | null = null;
  private detector: Detector | null = null;
  private view: View = 'menu';
  private lobby: ReturnType<typeof lobbyScreen> | null = null;
  private lobbyData: { players: LobbyPlayer[]; config: MatchConfig } = { players: [], config: { ...DEFAULT_CONFIG } };
  /** Aturan dan tim pertandingan yang sedang berjalan (dari pesan mulai host). */
  private matchConfig: MatchConfig = { ...DEFAULT_CONFIG };
  private teams: Record<string, Team> = {};
  private names: Record<string, string> = {};
  private scanStream: MediaStream | null = null;
  private preparing = false;
  private lastResult: HTMLElement | null = null;
  private compass = new Compass();
  private compassOk: Promise<boolean> = Promise.resolve(false);

  constructor(private d: MpDeps) {}

  get active() {
    return this.view !== 'menu' || !!this.session;
  }
  get playing() {
    return this.view === 'playing' ? this.pvp : null;
  }

  private setState(s: string) {
    document.body.dataset.state = s;
  }

  // ------------------------------------------------------------------ menu
  open(message?: Parameters<ReturnType<typeof mpMenuScreen>['message']>[0]) {
    this.view = 'menu';
    this.setState('mp');
    this.d.hud.el.hidden = true;
    const scr = mpMenuScreen({
      name: this.profile.name,
      sig: this.profile.sig,
      onProfile: (name, sig) => this.saveProfile({ name: cleanName(name), sig }),
      onScan: () => void this.openScan(),
      onCreate: () => void this.connect(scr, null),
      onJoin: (raw) => {
        const code = normalizeRoomCode(raw);
        if (!code) return scr.message({ kind: 'error', title: 'Kode tidak valid', body: 'Kode room terdiri dari 4 huruf, misalnya KQTR.' });
        void this.connect(scr, code);
      },
      onBack: () => this.d.exit(),
    });
    this.d.show(scr.root);
    if (message) scr.message(message);
    return scr;
  }

  private saveProfile(p: Profile) {
    this.profile = p;
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* penyimpanan penuh/diblokir */ }
    this.session?.setProfile(p);
  }

  private async connect(scr: ReturnType<typeof mpMenuScreen>, code: string | null) {
    // izin sensor gerak/kompas harus diminta langsung dari tap (iOS), sebelum menunggu jaringan
    this.compassOk = this.compass.start();
    scr.busy(true);
    scr.message({ kind: 'info', title: code ? `Menghubungi room ${code}…` : 'Membuat room…', body: 'Butuh koneksi internet.' });
    const profile = { ...this.profile, name: this.profile.name || 'Pemain' };
    try {
      const f = await transportFactory();
      this.session = code ? await MpSession.join(f, code, profile) : await MpSession.host(f, profile);
    } catch (e) {
      scr.busy(false);
      const kind = e instanceof TransportFailure ? e.kind : 'network';
      const msg: Record<string, [string, string]> = {
        'not-found': ['Room tidak ditemukan', 'Periksa kodenya, dan pastikan HP host masih membuka room.'],
        taken: ['Gagal membuat room', 'Coba sekali lagi.'],
        unsupported: ['Browser ini tidak mendukung', 'Buka di Chrome atau Safari versi terbaru.'],
        network: ['Tidak bisa terhubung', 'Periksa internet, lalu coba lagi. Jaringan kantor/sekolah kadang memblokir koneksi game.'],
      };
      const [title, body] = msg[kind] ?? msg.network;
      scr.message({ kind: 'error', title, body });
      return;
    }
    this.enterLobby();
  }

  // ------------------------------------------------------------------ scan baju
  private async openScan() {
    this.view = 'scan';
    const scr = scanScreen({
      onCapture: () => {
        const sig = this.captureShirt(scr.video);
        if (!sig) return scr.message('warn', 'Belum terbaca', 'Pastikan dada ada di dalam kotak dan ruangan cukup terang.');
        this.stopScan();
        this.saveProfile({ ...this.profile, sig });
        this.open({ kind: 'info', title: 'Warna baju tersimpan', body: 'Kalau ganti baju, scan lagi sebelum bermain.' });
      },
      onCancel: () => { this.stopScan(); this.open(); },
    });
    this.d.show(scr.root);
    // kamera belakang dilepas dulu: banyak HP tidak bisa membuka dua kamera sekaligus
    this.d.camera.stop();
    try {
      this.scanStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
      if (this.view !== 'scan') return this.stopScan();
      scr.video.srcObject = this.scanStream;
      await scr.video.play().catch(() => undefined);
      scr.ready(true);
    } catch {
      scr.message('error', 'Kamera depan tidak bisa dibuka', 'Pilih warna bajumu secara manual di menu sebelumnya.');
    }
  }

  private captureShirt(v: HTMLVideoElement): ColorSig | null {
    const vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return null;
    const c = document.createElement('canvas');
    c.width = c.height = 24;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    // sama dengan kotak panduan: tengah, bagian bawah gambar
    x.drawImage(v, vw * 0.32, vh * 0.6, vw * 0.36, vh * 0.28, 0, 0, 24, 24);
    return signatureFromPixels(x.getImageData(0, 0, 24, 24).data);
  }

  private stopScan() {
    this.scanStream?.getTracks().forEach((t) => t.stop());
    this.scanStream = null;
  }

  // ------------------------------------------------------------------ lobby
  private enterLobby() {
    const s = this.session!;
    this.view = 'lobby';
    this.setState('mp');
    this.d.hud.el.hidden = true;
    this.lobby = lobbyScreen({
      code: s.code,
      isHost: s.role === 'host',
      onConfig: (c) => s.setConfig(c),
      onTeam: (t) => s.setTeam(t),
      onStart: () => s.start(),
      onRetry: () => void this.prepare(),
      onLeave: () => this.leave(),
    });
    this.d.show(this.lobby.root);
    s.listen(this.events);
    this.renderLobby();
    void this.prepare();
  }

  private renderLobby() {
    if (this.view !== 'lobby' || !this.lobby || !this.session) return;
    this.lobby.set(this.lobbyData.players, this.lobbyData.config, this.session.selfId, this.session.canStart());
  }

  /** Siapkan HP ini: kamera belakang + model deteksi orang. Setelah itu lapor "siap". */
  private async prepare() {
    if (this.preparing || !this.session) return;
    this.preparing = true;
    const say = (k: 'info' | 'warn' | 'error', t: string, retry = false) => this.view === 'lobby' && this.lobby?.self(k, t, retry);
    try {
      say('info', 'Menyalakan kamera belakang…');
      const cam = await this.d.camera.start();
      document.body.dataset.cam = this.d.camera.active ? 'on' : 'off';
      if (cam !== 'ok') {
        say('error', cam === 'denied' ? 'Izin kamera ditolak. Izinkan kamera di pengaturan browser, lalu coba lagi.' : 'Kamera belakang tidak bisa dibuka.', true);
        return;
      }
      if (!this.detector) {
        say('info', 'Memuat pendeteksi orang… 0%');
        this.detector = await loadDetector((p) => say('info', `Memuat pendeteksi orang… ${Math.round(p * 100)}%`));
        // deteksi pertama paling lambat (shader GPU dikompilasi): lakukan sekarang, bukan saat bertanding
        say('info', 'Menyiapkan pendeteksi orang…');
        await this.warmUp(this.detector);
      }
      say('info', '');
      const compass = await this.compassOk;
      if (!compass) say('warn', 'Kompas tidak tersedia di HP ini. Pemain dikenali dari warna baju saja.');
      this.session?.setReady(true, compass);
    } catch (e) {
      say('error', `Pendeteksi orang gagal dimuat (${(e as Error).message || 'tidak diketahui'}).`, true);
    } finally {
      this.preparing = false;
    }
  }

  private async warmUp(det: Detector) {
    const v = this.d.camera.video;
    for (let i = 0; i < 40 && (v.readyState < 2 || !v.videoWidth); i++) await new Promise((r) => setTimeout(r, 100));
    try { await det.detect(v, performance.now()); } catch { /* dicoba lagi saat bertanding */ }
  }

  private events: Partial<SessionEvents> = {
    lobby: (players, config) => {
      this.lobbyData = { players, config };
      this.renderLobby();
    },
    start: (config, names, teams) => {
      this.names = names;
      this.matchConfig = config;
      this.teams = teams;
      this.startMatch();
    },
    state: (s) => this.pvp?.setState(s),
    events: (e) => this.pvp?.onEvents(e),
    end: (result) => {
      const stats = this.pvp?.stats ?? { shots: 0, hits: 0 };
      this.pvp?.stop();
      this.d.hud.el.hidden = true;
      void keepAwake(false);
      this.view = 'result';
      this.setState('mp');
      const reward = this.reward(result);
      this.d.sfx.play(reward.won ? 'kill' : 'ui');
      this.lastResult = mpResultScreen({
        result,
        config: this.matchConfig,
        reward,
        selfId: this.session?.selfId ?? '',
        stats,
        onLobby: () => this.enterLobbyAgain(),
        onLeave: () => this.leave(),
      });
      this.d.show(this.lastResult);
    },
    closed: (reason) => {
      this.teardown();
      const msg: Record<string, [string, string]> = {
        'host-left': ['Host keluar', 'Room ditutup. Salah satu dari kalian bisa membuat room baru.'],
        network: ['Koneksi terputus', 'Periksa internet, lalu buat atau gabung room lagi.'],
        'rejected-full': ['Room penuh', 'Maksimal 6 pemain dalam satu room.'],
        'rejected-started': ['Pertandingan sedang berjalan', 'Tunggu selesai, lalu gabung lagi.'],
        'rejected-version': ['Versi game berbeda', 'Muat ulang halaman di semua HP supaya versinya sama.'],
      };
      if (reason === 'left') return;
      const [title, body] = msg[reason] ?? msg.network;
      this.open({ kind: 'error', title, body });
    },
  };

  /** Hadiah pertandingan: kredit, peti suplai, catatan menang untuk pangkat. */
  private reward(r: MatchResult) {
    const self = this.session?.selfId ?? '';
    const me = r.standings.find((s) => s.id === self);
    const teamMode = this.matchConfig.mode === 'teams';
    const won = !!me && (teamMode ? r.winTeam !== null && r.winTeam === me.team : r.standings[0]?.id === self);
    const credits = me ? creditsForMatch(me.tags, won) : 0;
    const p = this.d.progress();
    const before = p.crates;
    p.mpMatches++;
    if (won) p.mpWins++;
    p.credits += credits;
    grantCrates(p, 1);
    this.d.saveProgress();
    return { won, credits, crates: p.crates - before };
  }

  private enterLobbyAgain() {
    this.view = 'lobby';
    this.lobby = null;
    const s = this.session;
    if (!s || s.closed) return this.open();
    // layar lobby dibangun ulang, data lobby terakhir dipakai sampai host mengirim yang baru
    this.enterLobby();
  }

  // ------------------------------------------------------------------ bertanding
  private startMatch() {
    if (!this.detector) return; // belum siap: host tidak bisa mulai sebelum semua siap
    this.pvp ??= new PvpGame({
      video: this.d.camera.video,
      hud: this.d.hud,
      flash: this.d.flash,
      sfx: this.d.sfx,
      detector: this.detector,
      selfId: () => this.session?.selfId ?? '',
      players: () => this.lobbyData.players,
      names: () => this.names,
      reportHit: (t, w, h) => this.session?.reportHit(t, w, h),
      reportGear: (g, t) => this.session?.throwGear(g, t),
      loadout: (): Loadout => (this.matchConfig.even ? EVEN_LOADOUT : this.d.progress().loadout),
      config: () => this.matchConfig,
      teams: () => this.teams,
      heading: () => this.compass.heading,
      sendHeading: (h) => this.session?.setHeading(h),
      fovDeg: this.d.fovDeg,
    });
    if (!this.pvp.overlay.isConnected) this.d.hudHost.prepend(this.pvp.overlay);
    this.view = 'playing';
    this.setState('mp-playing');
    this.d.ui.replaceChildren();
    this.d.hud.el.hidden = false;
    void keepAwake(true);
    this.pvp.start();
  }

  /** Tombol menu di HUD: pertandingan tidak berhenti. */
  openMenu() {
    if (this.view !== 'playing') return;
    this.view = 'menu-overlay';
    this.pvp?.setTrigger(false);
    this.d.show(
      mpMenuOverlay({
        onResume: () => this.resumeFromMenu(),
        onSettings: () => this.d.openSettings(),
        onLeave: () => this.leave(),
      }),
    );
  }

  private resumeFromMenu() {
    if (!this.session || this.session.closed) return this.open();
    this.view = 'playing';
    this.setState('mp-playing');
    this.d.ui.replaceChildren();
  }

  /** Kembali dari Pengaturan. */
  returnFromSettings() {
    if (this.view === 'menu-overlay') this.openMenuAgain();
    else if (this.view === 'lobby') this.enterLobby();
    else this.open();
  }
  private openMenuAgain() {
    this.view = 'playing';
    this.openMenu();
  }

  back() {
    if (this.view === 'playing') this.openMenu();
    else if (this.view === 'menu-overlay') this.resumeFromMenu();
    else if (this.view === 'menu') this.d.exit();
    else if (this.view === 'scan') { this.stopScan(); this.open(); }
    else this.leave();
  }

  onKey(e: KeyboardEvent, down: boolean) {
    const g = this.playing;
    if (!g) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!down || !e.repeat) g.setTrigger(down);
      this.d.hud.fire.el.toggleAttribute('data-pressed', down);
      return;
    }
    if (!down || e.repeat) return;
    if (e.key === '1') g.selectSlot(0);
    else if (e.key === '2') g.selectSlot(1);
    else if (e.key === 'g' || e.key === 'G') g.throwGear();
    else if (e.key === 'q' || e.key === 'Q') g.cycleWeapon();
    else if (e.key === 'r' || e.key === 'R') g.reload();
  }

  leave() {
    const s = this.session;
    this.teardown();
    s?.leave();
    this.d.exit();
  }

  private teardown() {
    this.stopScan();
    this.compass.stop();
    this.pvp?.dispose();
    this.pvp = null;
    this.session = null;
    this.lobby = null;
    this.names = {};
    this.lobbyData = { players: [], config: this.lobbyData.config };
    this.d.hud.el.hidden = true;
    void keepAwake(false);
    this.view = 'menu';
  }

  /** Untuk tes e2e. */
  get debug() {
    return { view: this.view, session: this.session, pvp: this.pvp, profile: this.profile };
  }
}
