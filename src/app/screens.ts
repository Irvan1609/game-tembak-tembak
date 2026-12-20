// Layar menu S01–S11 sebagai fungsi DOM murni. Setiap fungsi mengembalikan elemen root
// dan memanggil callback; state machine ada di app.ts.
import type { BestScore, SaveV1, Settings } from '../platform/storage';
import type { RunStats } from '../game/game';

export const GAME_NAME = 'KITAR'; // nama dari /replica-brand (replica/brand.md)

export const el = (html: string) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
};
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmt = (n: number) => Math.round(n).toLocaleString('id-ID');
export const on = (root: HTMLElement, sel: string, f: () => void) => root.querySelector<HTMLElement>(sel)!.addEventListener('click', f);

// ------------------------------------------------------------------ S01 Beranda
export function homeScreen(o: {
  best: BestScore | undefined;
  credits: number;
  rank: string;
  crates: number;
  warnings: { kind: 'warn' | 'error'; title: string; body: string }[];
  onPlay: () => void;
  onPractice: () => void;
  onMultiplayer: () => void;
  onArmory: () => void;
  onLocker: () => void;
  onScores: () => void;
  onSettings: () => void;
}) {
  const root = el(`
    <section class="screen" aria-labelledby="t-home">
      <div class="panel panel--plain">
        <h1 class="title" id="t-home"><img class="logo" src="${import.meta.env.BASE_URL}brand/kitar-logo.svg" alt="${esc(GAME_NAME)}" width="300" height="100" /></h1>
        <p class="subtitle">Drone datang dari segala arah. Putar badan, halau semuanya.</p>
        ${o.best ? `<p class="best">Skor terbaik <b>${fmt(o.best.score)}</b> · gelombang ${o.best.wave}</p>` : ''}
        <p class="best">${esc(o.rank)} · Kredit <b>${fmt(o.credits)}</b></p>
        <div class="stack warnings"></div>
        <button class="btn btn--primary btn--big" data-a="play" type="button">Main</button>
        <button class="btn btn--big" data-a="mp" type="button">Main bareng teman</button>
        <div class="row">
          <button class="btn" data-a="armory" type="button">Gudang senjata</button>
          <button class="btn" data-a="locker" type="button">Loker${o.crates ? ` <span class="badge">${o.crates}</span>` : ''}</button>
        </div>
        <div class="row">
          <button class="btn" data-a="practice" type="button">Latihan</button>
          <button class="btn" data-a="scores" type="button">Skor</button>
          <button class="btn" data-a="settings" type="button">Pengaturan</button>
        </div>
      </div>
    </section>`);
  const w = root.querySelector('.warnings')!;
  for (const x of o.warnings) w.append(el(`<div class="notice" data-kind="${x.kind}" role="note"><strong>${esc(x.title)}</strong>${esc(x.body)}</div>`));
  on(root, '[data-a=play]', o.onPlay);
  on(root, '[data-a=mp]', o.onMultiplayer);
  on(root, '[data-a=practice]', o.onPractice);
  on(root, '[data-a=armory]', o.onArmory);
  on(root, '[data-a=locker]', o.onLocker);
  on(root, '[data-a=scores]', o.onScores);
  on(root, '[data-a=settings]', o.onSettings);
  return root;
}

// ------------------------------------------------------------------ S02 Izin
export type CheckState = 'idle' | 'busy' | 'ok' | 'warn' | 'fail';
export function permissionScreen(o: { onAllow: () => void; onBack: () => void }) {
  const root = el(`
    <section class="screen" aria-labelledby="t-perm">
      <div class="panel">
        <h2 class="h2" id="t-perm">Dua izin, lalu langsung main</h2>
        <p class="p">Kamera belakang menampilkan ruanganmu sebagai arena. Sensor gerak membuat bidikan mengikuti arah HP.
          Gambar kamera tidak disimpan dan tidak dikirim ke mana pun.</p>
        <ul class="check" aria-live="polite">
          <li data-k="cam" data-state="idle"><span class="dot" aria-hidden="true"></span><span class="txt"><strong>Kamera</strong> belum diminta</span></li>
          <li data-k="ori" data-state="idle"><span class="dot" aria-hidden="true"></span><span class="txt"><strong>Sensor gerak</strong> belum diminta</span></li>
        </ul>
        <div class="stack msg"></div>
        <div class="stack actions">
          <button class="btn btn--primary btn--big" data-a="allow" type="button">Izinkan</button>
          <button class="btn btn--ghost" data-a="back" type="button">Kembali</button>
        </div>
      </div>
    </section>`);
  on(root, '[data-a=allow]', o.onAllow);
  on(root, '[data-a=back]', o.onBack);
  return {
    root,
    set(k: 'cam' | 'ori', state: CheckState, text: string) {
      const li = root.querySelector<HTMLElement>(`[data-k=${k}]`)!;
      li.dataset.state = state;
      li.querySelector('.txt')!.innerHTML = `<strong>${k === 'cam' ? 'Kamera' : 'Sensor gerak'}</strong> ${esc(text)}`;
    },
    /** Kunci semua tombol aksi selama izin diminta (tombolnya bisa sudah diganti oleh actions()). */
    busy(b: boolean) {
      root.querySelectorAll<HTMLButtonElement>('.actions button').forEach((btn) => (btn.disabled = b));
    },
    /** Ganti tombol aksi setelah hasil izin diketahui. */
    actions(buttons: { label: string; primary?: boolean; onClick: () => void }[], message?: { kind: 'warn' | 'error'; title: string; body: string }) {
      const m = root.querySelector('.msg')!;
      m.innerHTML = '';
      if (message) m.append(el(`<div class="notice" data-kind="${message.kind}" role="alert"><strong>${esc(message.title)}</strong>${esc(message.body)}</div>`));
      const a = root.querySelector('.actions')!;
      a.innerHTML = '';
      for (const b of buttons) {
        const btn = el(`<button class="btn ${b.primary ? 'btn--primary btn--big' : ''}" type="button">${esc(b.label)}</button>`);
        btn.addEventListener('click', b.onClick);
        a.append(btn);
      }
      (a.querySelector('button') as HTMLButtonElement | null)?.focus();
    },
  };
}

// ------------------------------------------------------------------ S03 Kalibrasi
export function calibrateScreen(o: { mode: 'sensor' | 'drag'; cameraOn: boolean; onStart: () => void; onBack: () => void }) {
  const text =
    o.mode === 'sensor'
      ? 'Berdiri di tengah ruangan. Pegang HP tegak setinggi dada, hadapkan ke arah yang lapang, lalu tekan Mulai. Arah ini jadi "depan".'
      : 'Sensor gerak tidak aktif. Seret layar (atau pakai tombol panah) untuk melihat ke sekeliling.';
  const root = el(`
    <section class="screen screen--clear" aria-labelledby="t-cal">
      <div class="calib">
        ${o.mode === 'sensor' ? '<div class="phone-hint" aria-hidden="true"></div>' : ''}
        <h2 class="h2" id="t-cal">Tentukan arah depan</h2>
        <p class="p">${esc(text)}</p>
        ${o.cameraOn ? '' : '<div class="notice" data-kind="warn">Main tanpa kamera: arena berlatar gelap.</div>'}
        <button class="btn btn--primary btn--big" data-a="start" type="button" style="width:100%">Mulai</button>
        <button class="btn btn--ghost" data-a="back" type="button">Kembali</button>
      </div>
    </section>`);
  on(root, '[data-a=start]', o.onStart);
  on(root, '[data-a=back]', o.onBack);
  return root;
}

// ------------------------------------------------------------------ S08 Jeda
export function pauseScreen(o: { onResume: () => void; onRecalibrate: () => void; onSettings: () => void; onQuit: () => void }) {
  const root = el(`
    <section class="screen" aria-labelledby="t-pause">
      <div class="panel">
        <h2 class="h2" id="t-pause">Jeda</h2>
        <button class="btn btn--primary btn--big" data-a="resume" type="button">Lanjut</button>
        <button class="btn" data-a="recal" type="button">Jadikan arah ini depan</button>
        <button class="btn" data-a="settings" type="button">Pengaturan</button>
        <button class="btn btn--ghost" data-a="quit" type="button">Keluar ke beranda</button>
      </div>
    </section>`);
  on(root, '[data-a=resume]', o.onResume);
  on(root, '[data-a=recal]', o.onRecalibrate);
  on(root, '[data-a=settings]', o.onSettings);
  on(root, '[data-a=quit]', o.onQuit);
  return root;
}

// ------------------------------------------------------------------ S09 Hasil
export function gameOverScreen(o: { stats: RunStats; record: boolean; credits: number; crates: number; onAgain: () => void; onHome: () => void }) {
  const s = o.stats;
  const acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0;
  const min = Math.floor(s.durationMs / 60000), sec = Math.floor((s.durationMs % 60000) / 1000);
  const root = el(`
    <section class="screen" aria-labelledby="t-over">
      <div class="panel">
        <h2 class="h2" id="t-over">${s.practice ? 'Latihan selesai' : 'Pertahananmu jebol'}</h2>
        ${o.record ? '<p class="record">Rekor baru!</p>' : ''}
        <dl class="stats">
          <div class="stat"><dt>Skor</dt><dd>${fmt(s.score)}</dd></div>
          <div class="stat"><dt>Gelombang</dt><dd>${s.wave}</dd></div>
          <div class="stat"><dt>Drone hancur</dt><dd>${fmt(s.kills)}</dd></div>
          <div class="stat"><dt>Akurasi</dt><dd>${acc}%</dd></div>
          ${s.bosses ? `<div class="stat"><dt>Boss tumbang</dt><dd>${s.bosses}</dd></div>` : ''}
        </dl>
        ${o.credits || o.crates ? `<p class="reward">+${fmt(o.credits)} kredit${o.crates ? ` · +${o.crates} peti suplai` : ''}</p>` : ''}
        ${s.practice ? '<p class="p" style="text-align:center">Skor latihan tidak dicatat.</p>' : ''}
        <p class="p" style="text-align:center">Bertahan ${min} menit ${sec} detik</p>
        <button class="btn btn--primary btn--big" data-a="again" type="button">Satu ronde lagi</button>
        <button class="btn btn--ghost" data-a="home" type="button">Beranda</button>
      </div>
    </section>`);
  on(root, '[data-a=again]', o.onAgain);
  on(root, '[data-a=home]', o.onHome);
  return root;
}

// ------------------------------------------------------------------ S10 Pengaturan
export function settingsScreen(o: { save: SaveV1; onChange: (s: Settings, fovDeg: number) => void; onBack: () => void; onTestSound: () => void }) {
  const st = { ...o.save.settings };
  let fov = o.save.calibration?.fovDeg ?? 65;
  const root = el(`
    <section class="screen" aria-labelledby="t-set">
      <div class="panel">
        <h2 class="h2" id="t-set">Pengaturan</h2>
        <div class="field">
          <label for="s-vol">Volume efek suara <output id="o-vol"></output></label>
          <input id="s-vol" type="range" min="0" max="1" step="0.05" />
        </div>
        <button class="btn" data-a="test" type="button">Tes suara</button>
        <label class="toggle" for="s-hap">Getar <input id="s-hap" type="checkbox" /></label>
        <label class="toggle" for="s-left">Mode kidal (tombol tembak di kiri) <input id="s-left" type="checkbox" /></label>
        <label class="toggle" for="s-cam">Pakai kamera <input id="s-cam" type="checkbox" /></label>
        <label class="toggle" for="s-soft">Kurangi kilat terang (granat kilat, kilatan tembak) <input id="s-soft" type="checkbox" /></label>
        <div class="field">
          <label for="s-fov">Lebar pandang kamera <output id="o-fov"></output></label>
          <input id="s-fov" type="range" min="45" max="90" step="1" />
          <small>Atur sampai drone terasa diam di tempatnya saat HP diputar. Kebanyakan HP: 60–70°.</small>
        </div>
        <div class="field">
          <label for="s-sens">Kepekaan seret (tanpa sensor) <output id="o-sens"></output></label>
          <input id="s-sens" type="range" min="0.25" max="3" step="0.05" />
        </div>
        <button class="btn btn--primary" data-a="back" type="button">Selesai</button>
      </div>
    </section>`);
  const q = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const vol = q<HTMLInputElement>('#s-vol'), hap = q<HTMLInputElement>('#s-hap'), left = q<HTMLInputElement>('#s-left');
  const soft = q<HTMLInputElement>('#s-soft');
  const cam = q<HTMLInputElement>('#s-cam'), fovI = q<HTMLInputElement>('#s-fov'), sens = q<HTMLInputElement>('#s-sens');
  vol.value = String(st.sfxVolume); hap.checked = st.haptics; left.checked = st.leftHanded; cam.checked = st.cameraEnabled;
  soft.checked = st.softFlash;
  fovI.value = String(fov); sens.value = String(st.sensitivity);
  const sync = () => {
    q('#o-vol').textContent = `${Math.round(st.sfxVolume * 100)}%`;
    q('#o-fov').textContent = `${fov}°`;
    q('#o-sens').textContent = `${st.sensitivity.toFixed(2)}×`;
  };
  const changed = () => {
    st.sfxVolume = +vol.value; st.haptics = hap.checked; st.leftHanded = left.checked; st.cameraEnabled = cam.checked;
    st.softFlash = soft.checked;
    st.sensitivity = +sens.value; fov = +fovI.value;
    sync();
    o.onChange({ ...st }, fov);
  };
  for (const i of [vol, hap, left, cam, soft, fovI, sens]) i.addEventListener('input', changed);
  sync();
  on(root, '[data-a=back]', o.onBack);
  on(root, '[data-a=test]', o.onTestSound);
  return root;
}

// ------------------------------------------------------------------ S11 Skor terbaik
export function scoresScreen(o: { scores: BestScore[]; onBack: () => void }) {
  const items = o.scores
    .map((b) => {
      const d = b.at ? new Date(b.at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) : '';
      return `<li><b>${fmt(b.score)}</b><span>gel. ${b.wave} · ${Math.round(b.accuracy * 100)}%</span><span>${esc(d)}</span></li>`;
    })
    .join('');
  const root = el(`
    <section class="screen" aria-labelledby="t-sc">
      <div class="panel">
        <h2 class="h2" id="t-sc">Skor terbaik</h2>
        ${items ? `<ol class="scores">${items}</ol>` : '<p class="empty">Belum ada skor. Main satu ronde dulu.</p>'}
        <p class="p" style="font-size:var(--fs-xs)">Disimpan hanya di perangkat ini.</p>
        <button class="btn btn--primary" data-a="back" type="button">Kembali</button>
      </div>
    </section>`);
  on(root, '[data-a=back]', o.onBack);
  return root;
}
