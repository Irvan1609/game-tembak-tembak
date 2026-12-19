// Layar mode bareng teman: menu (nama, warna baju, buat/gabung room), scan baju, lobby, hasil.
import { el, esc, on } from '../app/screens';
import { labToHex, rgbToLab, PRESET_SHIRTS, similarPairs, type ColorSig } from './color-sig';
import { TEAM_LABEL, type LobbyPlayer, type MatchConfig, type MatchResult, type Team } from './protocol';
import { CODE_LENGTH } from './room-code';

const swatch = (sig: ColorSig | null, label = '') =>
  sig
    ? `<span class="swatch" style="--sw:${labToHex(sig)}" role="img" aria-label="${esc(label || 'warna baju')}"></span>`
    : `<span class="swatch swatch--none" role="img" aria-label="belum ada warna baju"></span>`;

// ------------------------------------------------------------------ M1 Menu bareng teman
export function mpMenuScreen(o: {
  name: string;
  sig: ColorSig | null;
  onProfile: (name: string, sig: ColorSig | null) => void;
  onScan: () => void;
  onCreate: () => void;
  onJoin: (code: string) => void;
  onBack: () => void;
}) {
  let sig = o.sig;
  const root = el(`
    <section class="screen" aria-labelledby="t-mp">
      <div class="panel">
        <h2 class="h2" id="t-mp">Main bareng teman</h2>
        <p class="p">Semua pemain berada di tempat yang sama, masing-masing dengan HP sendiri. Bidik temanmu lewat kamera,
          tekan tembak. Yang paling banyak menumbangkan lawan menang.</p>
        <div class="field">
          <label for="mp-name">Namamu</label>
          <input id="mp-name" class="input" type="text" maxlength="14" autocomplete="nickname" enterkeyhint="done" />
        </div>
        <div class="field">
          <span class="lbl" id="mp-shirt-l">Warna bajumu <span class="shirt-now"></span></span>
          <small>Dipakai untuk mengenali siapa yang kena tembak. Pakai baju yang warnanya beda dari teman-temanmu.</small>
          <button class="btn" data-a="scan" type="button">Scan baju dengan kamera depan</button>
          <div class="presets" role="radiogroup" aria-labelledby="mp-shirt-l"></div>
        </div>
        <div class="stack msg"></div>
        <p class="p fine">Nama, warna baju dan arah kompas HP-mu terlihat oleh pemain di room yang sama. Gambar kamera tetap di HP-mu.
          <a href="${import.meta.env.BASE_URL}privasi/" target="_blank" rel="noopener">Kebijakan privasi</a></p>
        <button class="btn btn--primary btn--big" data-a="create" type="button">Buat room</button>
        <form class="join" novalidate>
          <label for="mp-code" class="lbl">Punya kode room?</label>
          <div class="row">
            <input id="mp-code" class="input input--code" type="text" inputmode="text" autocapitalize="characters" autocomplete="off"
              spellcheck="false" maxlength="${CODE_LENGTH + 2}" placeholder="ABCD" />
            <button class="btn" type="submit">Gabung</button>
          </div>
        </form>
        <button class="btn btn--ghost" data-a="back" type="button">Kembali</button>
      </div>
    </section>`);
  const name = root.querySelector<HTMLInputElement>('#mp-name')!;
  const code = root.querySelector<HTMLInputElement>('#mp-code')!;
  const now = root.querySelector('.shirt-now')!;
  const presets = root.querySelector('.presets')!;
  name.value = o.name;
  const emit = () => o.onProfile(name.value, sig);
  const sync = () => {
    now.innerHTML = swatch(sig);
    presets.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.hex === (sig && labToHex(sig)))));
  };
  for (const p of PRESET_SHIRTS) {
    const s = rgbToLab(...p.rgb);
    const b = el(`<button class="preset" type="button" role="radio" aria-checked="false" data-hex="${labToHex(s)}" aria-label="${esc(p.label)}" title="${esc(p.label)}">${swatch(s, p.label)}</button>`) as HTMLButtonElement;
    b.addEventListener('click', () => { sig = s; sync(); emit(); });
    presets.append(b);
  }
  name.addEventListener('change', emit);
  on(root, '[data-a=scan]', () => { emit(); o.onScan(); });
  on(root, '[data-a=create]', () => { emit(); o.onCreate(); });
  on(root, '[data-a=back]', o.onBack);
  root.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); emit(); o.onJoin(code.value); });
  sync();
  return {
    root,
    busy(b: boolean) {
      root.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input').forEach((x) => (x.disabled = b));
    },
    message(m: { kind: 'warn' | 'error' | 'info'; title: string; body: string } | null) {
      const box = root.querySelector('.msg')!;
      box.innerHTML = m ? `<div class="notice" data-kind="${m.kind}" role="alert"><strong>${esc(m.title)}</strong>${esc(m.body)}</div>` : '';
    },
  };
}

// ------------------------------------------------------------------ M2 Scan baju
export function scanScreen(o: { onCapture: () => void; onCancel: () => void }) {
  const root = el(`
    <section class="screen scan" aria-labelledby="t-scan">
      <div class="panel">
        <h2 class="h2" id="t-scan">Scan bajumu</h2>
        <p class="p">Pegang HP sejauh lengan. Wajah di atas, <strong>dada di dalam kotak</strong>. Tidak ada foto yang disimpan.</p>
        <div class="scan__view">
          <video class="scan__video" playsinline muted autoplay aria-hidden="true"></video>
          <div class="scan__box" aria-hidden="true"></div>
        </div>
        <div class="stack msg" aria-live="polite"></div>
        <button class="btn btn--primary btn--big" data-a="cap" type="button" disabled>Ambil warna</button>
        <button class="btn btn--ghost" data-a="cancel" type="button">Batal</button>
      </div>
    </section>`);
  on(root, '[data-a=cap]', o.onCapture);
  on(root, '[data-a=cancel]', o.onCancel);
  return {
    root,
    video: root.querySelector<HTMLVideoElement>('video')!,
    ready(on: boolean) {
      root.querySelector<HTMLButtonElement>('[data-a=cap]')!.disabled = !on;
    },
    message(kind: 'warn' | 'error', title: string, body: string) {
      root.querySelector('.msg')!.innerHTML = `<div class="notice" data-kind="${kind}" role="alert"><strong>${esc(title)}</strong>${esc(body)}</div>`;
    },
  };
}

// ------------------------------------------------------------------ M3 Lobby
export function lobbyScreen(o: {
  code: string;
  isHost: boolean;
  onConfig: (c: Partial<MatchConfig>) => void;
  onTeam: (t: Team) => void;
  onStart: () => void;
  onRetry: () => void;
  onLeave: () => void;
}) {
  const root = el(`
    <section class="screen" aria-labelledby="t-lobby">
      <div class="panel">
        <h2 class="h2" id="t-lobby">Room <span class="code">${esc(o.code)}</span></h2>
        <p class="p">${o.isHost ? 'Bacakan kode ini ke temanmu. Mereka pilih <strong>Main bareng teman</strong> lalu masukkan kodenya.' : 'Kamu sudah masuk. Tunggu host memulai pertandingan.'}</p>
        <p class="p rules" aria-live="polite"></p>
        <ul class="players" aria-label="Pemain" aria-live="polite"></ul>
        <div class="row team-pick" hidden>
          <button class="btn btn--small" data-team="0" type="button">Masuk ${TEAM_LABEL[0]}</button>
          <button class="btn btn--small" data-team="1" type="button">Masuk ${TEAM_LABEL[1]}</button>
        </div>
        <div class="stack status" aria-live="polite"></div>
        ${o.isHost ? `
        <div class="row cfg">
          <div class="field"><label for="cfg-mode">Mode</label>
            <select id="cfg-mode" class="input"><option value="ffa">Bebas (tiap orang sendiri)</option><option value="teams">Dua tim</option></select></div>
          <div class="field"><label for="cfg-life">Aturan</label>
            <select id="cfg-life" class="input"><option value="tags">Kejar tag</option><option value="life">Satu nyawa</option></select></div>
        </div>
        <div class="field"><label for="cfg-even">Aturan senjata</label>
          <select id="cfg-even" class="input"><option value="own">Masing-masing (Gudang senjata)</option><option value="even">Setara (senjata dasar)</option></select></div>
        <div class="row cfg">
          <div class="field" data-tags><label for="cfg-tags">Menang di</label>
            <select id="cfg-tags" class="input"><option value="5">5 tag</option><option value="10">10 tag</option><option value="15">15 tag</option><option value="25">25 tag</option></select></div>
          <div class="field"><label for="cfg-min">Batas waktu</label>
            <select id="cfg-min" class="input"><option value="3">3 menit</option><option value="5">5 menit</option><option value="10">10 menit</option></select></div>
        </div>
        <button class="btn btn--primary btn--big" data-a="start" type="button" disabled>Mulai pertandingan</button>` : ''}
        <button class="btn btn--ghost" data-a="leave" type="button">Keluar dari room</button>
      </div>
    </section>`);
  on(root, '[data-a=leave]', o.onLeave);
  if (o.isHost) {
    on(root, '[data-a=start]', o.onStart);
    const tags = root.querySelector<HTMLSelectElement>('#cfg-tags')!, min = root.querySelector<HTMLSelectElement>('#cfg-min')!;
    tags.addEventListener('change', () => o.onConfig({ tagsToWin: +tags.value }));
    const mode = root.querySelector<HTMLSelectElement>('#cfg-mode')!, life = root.querySelector<HTMLSelectElement>('#cfg-life')!;
    const even = root.querySelector<HTMLSelectElement>('#cfg-even')!;
    mode.addEventListener('change', () => o.onConfig({ mode: mode.value === 'teams' ? 'teams' : 'ffa' }));
    life.addEventListener('change', () => o.onConfig({ life: life.value === 'life' }));
    even.addEventListener('change', () => o.onConfig({ even: even.value === 'even' }));
    min.addEventListener('change', () => o.onConfig({ durationMs: +min.value * 60_000 }));
  }
  root.querySelectorAll<HTMLButtonElement>('[data-team]').forEach((b) => b.addEventListener('click', () => o.onTeam(+b.dataset.team! as Team)));
  return {
    root,
    set(players: LobbyPlayer[], config: MatchConfig, selfId: string, canStart: boolean) {
      const teams = config.mode === 'teams';
      const similar = similarPairs(players);
      const ul = root.querySelector('.players')!;
      root.querySelector('.rules')!.textContent = rulesText(config);
      const me = players.find((p) => p.id === selfId);
      const pick = root.querySelector<HTMLElement>('.team-pick')!;
      pick.hidden = !teams;
      pick.querySelectorAll<HTMLButtonElement>('[data-team]').forEach((b) => b.setAttribute('aria-pressed', String(me?.team === +b.dataset.team!)));
      const sorted = teams ? [...players].sort((a, b) => a.team - b.team) : players;
      ul.innerHTML = sorted
        .map((p) => `<li${p.id === selfId ? ' data-self' : ''}${teams ? ` data-team="${p.team}"` : ''}>${swatch(p.sig, `baju ${p.name}`)}<span class="pn">${esc(p.name)}${p.id === selfId ? ' (kamu)' : ''}${p.host ? ' · host' : ''}${teams ? ` · ${TEAM_LABEL[p.team]}` : ''}</span>
          ${p.compass ? '<span class="pc">kompas</span>' : ''}<span class="pr" data-ready="${p.ready}">${p.ready ? 'siap' : 'menyiapkan…'}</span></li>`)
        .join('');
      const warn: string[] = [];
      const name = (id: string) => players.find((p) => p.id === id)?.name ?? '?';
      for (const [a, b] of similar) warn.push(`Baju ${name(a)} dan ${name(b)} terlalu mirip. Salah satu ganti baju lalu scan ulang.`);
      if (players.length > 2) for (const p of players) if (!p.sig) warn.push(`${p.name} belum memilih warna baju.`);
      if (players.length < 2) warn.push('Butuh minimal 2 pemain.');
      else if (teams && new Set(players.map((p) => p.team)).size < 2) warn.push('Kedua tim harus punya pemain.');
      const st = root.querySelector('.stack.status')!;
      st.querySelectorAll('.notice[data-src=lobby]').forEach((n) => n.remove());
      for (const w of warn) st.append(el(`<div class="notice" data-kind="warn" data-src="lobby">${esc(w)}</div>`));
      if (o.isHost) {
        root.querySelector<HTMLSelectElement>('#cfg-tags')!.value = String(config.tagsToWin);
        root.querySelector<HTMLSelectElement>('#cfg-mode')!.value = config.mode;
        root.querySelector<HTMLSelectElement>('#cfg-life')!.value = config.life ? 'life' : 'tags';
        root.querySelector<HTMLSelectElement>('#cfg-even')!.value = config.even ? 'even' : 'own';
        root.querySelector<HTMLElement>('[data-tags]')!.hidden = config.life;
        root.querySelector<HTMLSelectElement>('#cfg-min')!.value = String(Math.round(config.durationMs / 60_000));
        root.querySelector<HTMLButtonElement>('[data-a=start]')!.disabled = !canStart;
      }
    },
    /** Status persiapan HP ini (kamera belakang, model deteksi). */
    self(kind: 'info' | 'warn' | 'error', text: string, retry = false) {
      const st = root.querySelector('.stack.status')!;
      st.querySelector('[data-src=self]')?.remove();
      if (!text) return;
      const n = el(`<div class="notice" data-kind="${kind}" data-src="self" role="${kind === 'error' ? 'alert' : 'status'}">${esc(text)}</div>`);
      if (retry) {
        const b = el('<button class="btn" type="button">Coba lagi</button>');
        b.addEventListener('click', o.onRetry);
        n.append(b);
      }
      st.prepend(n);
    },
  };
}

/** Ringkasan aturan untuk semua pemain di lobby. */
export function rulesText(c: MatchConfig) {
  const mode = c.mode === 'teams' ? 'Dua tim' : 'Bebas';
  const rule = c.life ? 'satu nyawa, yang terakhir bertahan menang' : `menang di ${c.tagsToWin} tag`;
  const arms = c.even ? 'senjata setara' : 'senjata masing-masing';
  return `${mode} · ${rule} · ${Math.round(c.durationMs / 60_000)} menit · ${arms}`;
}

// ------------------------------------------------------------------ M4 Hasil (podium tiga besar + klasemen)
export function mpResultScreen(o: {
  result: MatchResult;
  config: MatchConfig;
  selfId: string;
  stats: { shots: number; hits: number };
  reward: { won: boolean; credits: number; crates: number };
  onLobby: () => void;
  onLeave: () => void;
}) {
  const { standings, winTeam, teamTags } = o.result;
  const teams = o.config.mode === 'teams';
  const win = standings[0];
  const me = standings.find((s) => s.id === o.selfId);
  const meRank = me ? standings.indexOf(me) + 1 : 0;
  const title = teams
    ? winTeam === null ? 'Seri' : me && me.team === winTeam ? 'Timmu menang!' : `${TEAM_LABEL[winTeam]} menang`
    : win && win.id === o.selfId ? 'Kamu juara!' : win ? `${win.name} juara` : 'Pertandingan selesai';
  const acc = o.stats.shots ? Math.round((o.stats.hits / o.stats.shots) * 100) : 0;
  // podium: juara 2 di kiri, juara 1 di tengah (paling tinggi), juara 3 di kanan
  const top = standings.slice(0, 3);
  const podium = [top[1], top[0], top[2]]
    .map((s) => {
      if (!s) return '';
      const place = standings.indexOf(s) + 1;
      return `<li class="podium__step" data-place="${place}"${s.id === o.selfId ? ' data-self' : ''}${teams ? ` data-team="${s.team}"` : ''}>
        <span class="podium__name">${esc(s.name)}</span><span class="podium__tags">${s.tags} tag</span>
        <span class="podium__block" aria-hidden="true">${place}</span><span class="sr-only">juara ${place}</span></li>`;
    })
    .join('');
  const root = el(`
    <section class="screen" aria-labelledby="t-res">
      <div class="panel">
        <h2 class="h2" id="t-res">${esc(title)}</h2>
        ${teams ? `<p class="p" style="text-align:center">${TEAM_LABEL[0]} ${teamTags[0]} tag · ${TEAM_LABEL[1]} ${teamTags[1]} tag</p>` : ''}
        <ol class="podium" aria-label="Tiga besar">${podium}</ol>
        ${meRank ? `<p class="p" style="text-align:center">Kamu peringkat <strong>${meRank}</strong> dari ${standings.length} · akurasi ${acc}%</p>` : ''}
        <p class="reward">+${o.reward.credits} kredit${o.reward.crates ? ` · +${o.reward.crates} peti suplai` : ''}${o.reward.won ? ' · kemenangan dicatat untuk pangkat' : ''}</p>
        <table class="standings">
          <caption class="sr-only">Klasemen akhir</caption>
          <thead><tr><th scope="col">#</th><th scope="col">Pemain</th>${teams ? '<th scope="col">Tim</th>' : ''}<th scope="col">Tag</th><th scope="col">Tumbang</th></tr></thead>
          <tbody>${standings
            .map((s, i) => `<tr${s.id === o.selfId ? ' data-self' : ''}><td>${i + 1}</td><th scope="row">${esc(s.name)}</th>${teams ? `<td>${TEAM_LABEL[s.team]}</td>` : ''}<td>${s.tags}</td><td>${s.downs}</td></tr>`)
            .join('')}</tbody>
        </table>
        <button class="btn btn--primary btn--big" data-a="lobby" type="button">Kembali ke room</button>
        <button class="btn btn--ghost" data-a="leave" type="button">Keluar</button>
      </div>
    </section>`);
  on(root, '[data-a=lobby]', o.onLobby);
  on(root, '[data-a=leave]', o.onLeave);
  return root;
}

// ------------------------------------------------------------------ M5 Menu saat bertanding (tidak menjeda)
export function mpMenuOverlay(o: { onResume: () => void; onSettings: () => void; onLeave: () => void }) {
  const root = el(`
    <section class="screen" aria-labelledby="t-mpm">
      <div class="panel">
        <h2 class="h2" id="t-mpm">Menu</h2>
        <p class="p">Pertandingan tetap berjalan. Teman masih bisa menembakmu.</p>
        <button class="btn btn--primary btn--big" data-a="resume" type="button">Kembali bertanding</button>
        <button class="btn" data-a="settings" type="button">Pengaturan</button>
        <button class="btn btn--ghost" data-a="leave" type="button">Keluar dari room</button>
      </div>
    </section>`);
  on(root, '[data-a=resume]', o.onResume);
  on(root, '[data-a=settings]', o.onSettings);
  on(root, '[data-a=leave]', o.onLeave);
  return root;
}
