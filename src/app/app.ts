// State machine aplikasi: beranda → izin → kalibrasi → main ⇄ jeda → hasil.
import { Camera, isInAppBrowser, type CameraResult } from '../platform/camera';
import { OrientationSource, type OrientationResult } from '../platform/orientation';
import { setHapticsEnabled } from '../platform/haptics';
import { addScore, loadSave, writeSave, type SaveV1 } from '../platform/storage';
import { keepAwake, onLifecycle, isNative } from '../platform/lifecycle';
import { coverVerticalFov } from '../ar/fov';
import { Hud } from '../ui/hud';
import { MuzzleFlash } from '../fx/muzzle-flash';
import { sfx } from '../audio/sfx';
import { Game, type RunStats } from '../game/game';
import { loadPalette } from '../render/palette';
import { MpController } from '../mp/controller';
import {
  calibrateScreen, gameOverScreen, homeScreen, pauseScreen, permissionScreen, scoresScreen, settingsScreen,
} from './screens';

type State = 'home' | 'permission' | 'calibrate' | 'playing' | 'paused' | 'gameover' | 'settings' | 'scores' | 'mp';

export class App {
  private state: State = 'home';
  private save: SaveV1 = loadSave();
  private camera: Camera;
  private orientation = new OrientationSource();
  private hud: Hud;
  private flash: MuzzleFlash;
  private game: Game | null = null;
  private ui: HTMLElement;
  private canvas: HTMLCanvasElement;
  private permsAsked = false;
  private cameraResult: CameraResult | 'skipped' = 'skipped';
  private orientResult: OrientationResult | null = null;
  private settingsReturn: State = 'home';
  private raf = 0;
  private mp: MpController;

  constructor(root: { video: HTMLVideoElement; canvas: HTMLCanvasElement; ui: HTMLElement; hudHost: HTMLElement }) {
    this.camera = new Camera(root.video);
    this.canvas = root.canvas;
    this.ui = root.ui;
    // tombol HUD dipakai bersama mode solo dan mode bareng teman
    this.hud = new Hud({
      onFire: (down) => (this.mp.playing ?? this.game)?.setTrigger(down),
      onAim: (on) => (this.mp.playing ?? this.game)?.setAim(on),
      onWeapon: (w) => (this.mp.playing ?? this.game)?.selectWeapon(w),
      onPause: () => (this.state === 'mp' ? this.mp.openMenu() : this.pause()),
    });
    this.hud.el.hidden = true;
    root.hudHost.append(this.hud.el);
    this.flash = new MuzzleFlash(MuzzleFlash.colorsFromCss(), this.hud.el);
    root.hudHost.append(this.flash.canvas);
    this.orientation.enableDrag(this.canvas);
    this.mp = new MpController({
      ui: this.ui,
      hudHost: root.hudHost,
      hud: this.hud,
      flash: this.flash,
      camera: this.camera,
      sfx,
      show: (n) => this.show(n),
      openSettings: () => this.openSettings('mp'),
      exit: () => this.go('home'),
      fovDeg: () => this.save.calibration?.fovDeg ?? 65,
    });
    this.applySettings();

    // audio harus dibuka oleh gestur pertama
    const unlock = () => void sfx.unlock();
    addEventListener('pointerdown', unlock, { capture: true });
    addEventListener('keydown', unlock, { capture: true });

    onLifecycle({
      hidden: () => {
        if (this.state === 'playing') this.pause();
        this.mp.playing?.setTrigger(false);
        void keepAwake(false);
        void sfx.suspend();
      },
      visible: () => {
        if (this.save.settings.cameraEnabled && this.cameraResult === 'ok' && !this.camera.active) void this.camera.start();
      },
      back: () => {
        if (this.state === 'mp') this.mp.back();
        else if (this.state === 'playing') this.pause();
        else if (this.state === 'paused') this.resume();
        else if (this.state !== 'home') this.go('home');
      },
    });
    addEventListener('keydown', this.onKey);
    addEventListener('keyup', this.onKeyUp);

    this.go('home');
    this.raf = requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------------ loop
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    if (this.game && !['home', 'permission', 'scores', 'mp'].includes(this.state) && !(this.state === 'settings' && this.settingsReturn === 'mp')) this.game.frame(now);
  };

  private baseFov = () =>
    coverVerticalFov({
      screenW: innerWidth,
      screenH: innerHeight,
      videoW: this.camera.active ? this.camera.video.videoWidth : null,
      videoH: this.camera.active ? this.camera.video.videoHeight : null,
      longSideFovDeg: this.save.calibration?.fovDeg ?? 65,
    });

  private ensureGame() {
    if (this.game) return this.game;
    this.game = new Game({
      canvas: this.canvas,
      video: this.camera.video,
      hud: this.hud,
      flash: this.flash,
      sfx,
      palette: loadPalette(),
      orientation: (dt) => this.orientation.update(dt),
      baseFov: this.baseFov,
      events: { onDead: (s) => this.onDead(s) },
    });
    return this.game;
  }

  // ------------------------------------------------------------------ transisi
  private show(node: HTMLElement) {
    this.ui.replaceChildren(node);
    const first = node.querySelector<HTMLElement>('.btn--primary, button');
    // fokus untuk keyboard tanpa memunculkan cincin fokus saat disentuh
    first?.focus({ preventScroll: true });
  }

  private clearUi() {
    this.ui.replaceChildren();
  }

  private go(s: State) {
    this.state = s;
    document.body.dataset.state = s;
    this.hud.el.hidden = !(s === 'playing');
    if (s !== 'playing') this.game?.setTrigger(false);
    switch (s) {
      case 'home':
        this.show(
          homeScreen({
            best: this.save.bestScores[0],
            warnings: this.warnings(),
            onPlay: () => this.play(),
            onMultiplayer: () => this.openMp(),
            onScores: () => this.go('scores'),
            onSettings: () => this.openSettings('home'),
          }),
        );
        break;
      case 'scores':
        this.show(scoresScreen({ scores: this.save.bestScores, onBack: () => this.go('home') }));
        break;
      case 'permission':
        this.showPermission();
        break;
      case 'calibrate':
        this.show(
          calibrateScreen({
            mode: this.orientation.mode,
            cameraOn: this.camera.active,
            onStart: () => this.startRun(),
            onBack: () => this.go('home'),
          }),
        );
        break;
      case 'playing':
        this.clearUi();
        void keepAwake(true);
        break;
      case 'paused':
        this.show(
          pauseScreen({
            onResume: () => this.resume(),
            onRecalibrate: () => {
              this.orientation.calibrate();
              this.resume();
            },
            onSettings: () => this.openSettings('paused'),
            onQuit: () => {
              this.game?.reset();
              this.go('home');
            },
          }),
        );
        break;
      case 'settings':
        this.show(
          settingsScreen({
            save: this.save,
            onChange: (st, fov) => {
              const camChanged = st.cameraEnabled !== this.save.settings.cameraEnabled;
              this.save.settings = st;
              this.save.calibration = { fovDeg: fov };
              writeSave(this.save);
              this.applySettings();
              if (camChanged) void this.syncCamera();
            },
            onTestSound: () => sfx.play('pistol'),
            onBack: () => {
              if (this.settingsReturn !== 'mp') return this.go(this.settingsReturn);
              this.state = 'mp';
              this.mp.returnFromSettings();
            },
          }),
        );
        break;
      case 'mp':
        break; // layar diatur MpController
      case 'gameover':
        break; // ditampilkan oleh onDead (butuh statistik)
    }
  }

  private warnings() {
    const w: { kind: 'warn' | 'error'; title: string; body: string }[] = [];
    if (!window.isSecureContext) w.push({ kind: 'error', title: 'Kamera tidak bisa dipakai di alamat ini', body: 'Buka lewat https:// atau localhost. Di alamat http biasa, browser memblokir kamera dan sensor.' });
    if (isInAppBrowser()) w.push({ kind: 'warn', title: 'Sebaiknya buka di Chrome atau Safari', body: 'Browser di dalam aplikasi media sosial sering memblokir kamera.' });
    return w;
  }

  private openMp() {
    this.game?.reset();
    this.go('mp');
    this.mp.open();
  }

  private play() {
    if (this.permsAsked) this.go('calibrate');
    else this.go('permission');
  }

  // ------------------------------------------------------------------ S02 izin
  private showPermission() {
    const scr = permissionScreen({ onAllow: () => void this.askPermissions(scr), onBack: () => this.go('home') });
    if (!this.save.settings.cameraEnabled) scr.set('cam', 'warn', 'dimatikan di pengaturan');
    this.show(scr.root);
  }

  private async askPermissions(scr: ReturnType<typeof permissionScreen>) {
    scr.busy(true);
    // iOS: requestPermission harus dipanggil langsung dari tap, sebelum await lain.
    const oriP = this.orientation.request();
    scr.set('ori', 'busy', 'meminta izin…');
    const camP: Promise<CameraResult | 'skipped'> = this.save.settings.cameraEnabled ? this.camera.start() : Promise.resolve('skipped');
    if (this.save.settings.cameraEnabled) scr.set('cam', 'busy', 'meminta izin…');
    const [ori, cam] = await Promise.all([oriP, camP]);
    this.orientResult = ori;
    this.cameraResult = cam;
    this.permsAsked = true;
    this.syncCameraClass();

    const camText: Record<CameraResult | 'skipped', [Parameters<typeof scr.set>[1], string]> = {
      ok: ['ok', 'aktif'],
      denied: ['fail', 'ditolak'],
      unavailable: ['fail', 'tidak ditemukan atau sedang dipakai aplikasi lain'],
      insecure: ['fail', 'diblokir karena alamat bukan https'],
      error: ['fail', `gagal (${this.camera.lastError || 'tidak diketahui'})`],
      skipped: ['warn', 'dimatikan di pengaturan'],
    };
    const oriText: Record<OrientationResult, [Parameters<typeof scr.set>[1], string]> = {
      ok: ['ok', 'aktif'],
      denied: ['warn', 'ditolak: kamu bisa membidik dengan menyeret layar'],
      'no-sensor': ['warn', 'tidak ada data: kamu bisa membidik dengan menyeret layar'],
    };
    scr.set('cam', ...camText[cam]);
    scr.set('ori', ...oriText[ori]);
    scr.busy(false);
    if (ori !== 'ok') this.orientation.useDragMode();

    if (cam === 'ok' || cam === 'skipped') {
      if (ori === 'ok') return this.go('calibrate');
      return scr.actions([{ label: 'Lanjut', primary: true, onClick: () => this.go('calibrate') }]);
    }
    const help =
      cam === 'denied'
        ? isNative()
          ? 'Buka Pengaturan Android → Aplikasi → izin Kamera, lalu coba lagi.'
          : 'Ketuk ikon gembok/kamera di bilah alamat, izinkan kamera, lalu coba lagi.'
        : cam === 'insecure'
          ? 'Buka game lewat https:// (atau localhost).'
          : 'Tutup aplikasi lain yang memakai kamera, lalu coba lagi.';
    scr.actions(
      [
        { label: 'Coba lagi', primary: true, onClick: () => void this.askPermissions(scr) },
        { label: 'Main tanpa kamera (latar gelap)', onClick: () => this.go('calibrate') },
      ],
      { kind: 'error', title: 'Kamera tidak aktif', body: help },
    );
  }

  private syncCameraClass() {
    document.body.dataset.cam = this.camera.active ? 'on' : 'off';
  }

  private async syncCamera() {
    if (this.save.settings.cameraEnabled && this.permsAsked) this.cameraResult = await this.camera.start();
    else if (!this.save.settings.cameraEnabled) this.camera.stop();
    this.syncCameraClass();
  }

  // ------------------------------------------------------------------ main
  /** recalibrate=false: arah depan dari run sebelumnya dipertahankan (Main lagi). */
  private startRun(recalibrate = true) {
    const g = this.ensureGame();
    g.reset();
    if (recalibrate) this.orientation.calibrate();
    this.go('playing');
    g.start();
  }

  private pause() {
    if (this.state !== 'playing') return;
    this.game?.pause();
    this.go('paused');
  }

  private resume() {
    this.go('playing');
    this.game?.resume();
  }

  private openSettings(from: State) {
    this.settingsReturn = from;
    this.go('settings');
  }

  private onDead(s: RunStats) {
    const record = addScore(this.save, {
      score: s.score,
      wave: s.wave,
      kills: s.kills,
      accuracy: s.shots ? s.hits / s.shots : 0,
      at: new Date().toISOString(),
    });
    writeSave(this.save);
    void keepAwake(false);
    // beri waktu ledakan terakhir terlihat
    setTimeout(() => {
      this.go('gameover');
      this.show(
        gameOverScreen({
          stats: s,
          record,
          onAgain: () => this.startRun(false),
          onHome: () => this.go('home'),
        }),
      );
    }, 900);
  }

  private applySettings() {
    const st = this.save.settings;
    sfx.volume = st.sfxVolume;
    setHapticsEnabled(st.haptics);
    this.hud.setHand(st.leftHanded ? 'left' : 'right');
    this.orientation.sensitivity = st.sensitivity;
  }

  // ------------------------------------------------------------------ keyboard (desktop)
  private onKey = (e: KeyboardEvent) => {
    if (this.state === 'mp') {
      if (e.key === 'Escape') this.mp.back();
      else this.mp.onKey(e, true);
      return;
    }
    if (e.key === 'Escape') {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
      return;
    }
    if (this.state !== 'playing' || !this.game || e.repeat) return;
    const g = this.game;
    if (e.code === 'Space') {
      e.preventDefault();
      g.setTrigger(true);
      this.hud.fire.el.setAttribute('data-pressed', '');
    } else if (e.key === '1') g.selectWeapon('pistol');
    else if (e.key === '2') g.selectWeapon('smg');
    else if (e.key === '3') g.selectWeapon('rocket');
    else if (e.key === 'q' || e.key === 'Q') g.cycleWeapon();
    else if (e.key === 'r' || e.key === 'R') g.reload();
    else if (e.key === 'a' || e.key === 'A' || e.key === 'Shift') {
      const on = this.hud.aim.el.getAttribute('aria-pressed') !== 'true';
      this.hud.aim.set(on);
      g.setAim(on);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (this.state === 'mp') return this.mp.onKey(e, false);
    if (e.code === 'Space') {
      this.game?.setTrigger(false);
      this.hud.fire.el.removeAttribute('data-pressed');
    }
  };

  /** Untuk tes e2e. */
  get debug() {
    return { state: this.state, mp: this.mp, game: this.game, orientation: this.orientation, camera: this.camera, orientResult: this.orientResult, cameraResult: this.cameraResult };
  }

  dispose() {
    cancelAnimationFrame(this.raf);
  }
}
