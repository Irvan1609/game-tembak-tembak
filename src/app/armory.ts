// Layar Gudang senjata (pilih dan beli senjata/granat) dan Loker (peti suplai, kosmetik, pangkat).
// DOM murni; perubahan progres dikembalikan lewat onChange, penyimpanan di app.ts.
import {
  CLASS_LABEL, GEAR, GEAR_IDS, RARITY_LABEL, WEAPONS, WEAPON_IDS, type WeaponClass, type WeaponId,
} from '../data/balance';
import {
  buyGear, buyWeapon, COSMETICS, CRATE_ODDS, CRATES_PER_DAY, equipCosmetic, equipGear, equipWeapon, openCrate, rankOf,
  type CrateReward, type Progress,
} from '../game/progress';
import { icons } from '../ui/icons';
import { el, esc, on } from './screens';

const fmt = (n: number) => Math.round(n).toLocaleString('id-ID');
const CLASS_ORDER: WeaponClass[] = ['pistol', 'smg', 'rifle', 'marksman', 'shotgun', 'lmg', 'rocket'];

/** Nilai 0..1 untuk bar statistik (dibanding senjata terkuat di daftar). */
function statBars(w: WeaponId) {
  const d = WEAPONS[w];
  const dps = (x: typeof d) => x.damage * (x.pellets ?? 1) * (x.burst ?? 1) * x.fireRate;
  const all = WEAPON_IDS.map((k) => WEAPONS[k]);
  const max = (f: (x: typeof d) => number) => Math.max(...all.map(f));
  const perShot = (x: typeof d) => x.damage * (x.pellets ?? 1);
  return [
    ['Per tembakan', perShot(d) / max(perShot)],
    ['Laju', d.fireRate * (d.burst ?? 1) / max((x) => x.fireRate * (x.burst ?? 1))],
    ['Damage per detik', dps(d) / max(dps)],
    ['Magasin', d.magazine / max((x) => x.magazine)],
  ] as const;
}

// ------------------------------------------------------------------ S12 Gudang senjata
export function armoryScreen(o: { progress: Progress; onChange: (p: Progress) => void; onBack: () => void }) {
  const p = o.progress;
  let slot: 'primary' | 'secondary' = 'primary';
  const root = el(`
    <section class="screen" aria-labelledby="t-arm">
      <div class="panel panel--wide">
        <h2 class="h2" id="t-arm">Gudang senjata</h2>
        <p class="credits" aria-live="polite" tabindex="-1"></p>
        <div class="loadout" role="group" aria-label="Senjata dibawa"></div>
        <fieldset class="seg">
          <legend>Pasang ke</legend>
          <label><input type="radio" name="slot" value="primary" checked /> Slot 1 (utama)</label>
          <label><input type="radio" name="slot" value="secondary" /> Slot 2 (cadangan)</label>
        </fieldset>
        <div class="armory"></div>
        <h3 class="h3">Granat</h3>
        <div class="armory armory--gear"></div>
        <button class="btn btn--primary" data-a="back" type="button">Selesai</button>
      </div>
    </section>`);
  const list = root.querySelector('.armory:not(.armory--gear)')!;
  const gearList = root.querySelector('.armory--gear')!;
  const say = root.querySelector('.credits')!;

  const render = (msg = '') => {
    say.innerHTML = `Kredit <b>${fmt(p.credits)}</b>${msg ? ` · ${esc(msg)}` : ''}`;
    const lo = p.loadout;
    root.querySelector('.loadout')!.innerHTML =
      `<div class="lo"><span>Slot 1</span>${icons[WEAPONS[lo.primary].cls]}<b>${esc(WEAPONS[lo.primary].label)}</b></div>` +
      `<div class="lo"><span>Slot 2</span>${icons[WEAPONS[lo.secondary].cls]}<b>${esc(WEAPONS[lo.secondary].label)}</b></div>` +
      `<div class="lo"><span>Granat</span>${icons[lo.gear]}<b>${esc(GEAR[lo.gear].label)}</b></div>`;

    list.innerHTML = CLASS_ORDER.map((cls) => {
      const items = WEAPON_IDS.filter((w) => WEAPONS[w].cls === cls).map((w) => {
        const d = WEAPONS[w];
        const owned = p.owned.includes(w);
        const inSlot = lo.primary === w ? 1 : lo.secondary === w ? 2 : 0;
        const bars = statBars(w).map(([k, v]) => `<div class="gstat"><span>${k}</span><i style="--v:${v.toFixed(2)}"></i></div>`).join('');
        const action = owned
          ? `<button class="btn btn--small" type="button" data-equip="${w}" ${inSlot === (slot === 'primary' ? 1 : 2) ? 'disabled' : ''}>${inSlot ? `Di slot ${inSlot}` : 'Pasang'}<span class="sr-only"> ${esc(d.label)}</span></button>`
          : `<button class="btn btn--small btn--primary" type="button" data-buy="${w}" ${p.credits < d.price ? 'disabled' : ''}>Beli<span class="sr-only"> ${esc(d.label)}</span> · ${fmt(d.price)}<span class="sr-only"> kredit</span></button>`;
        return `<li class="gun" data-rarity="${d.rarity}" ${inSlot ? 'data-equipped' : ''}>
          <div class="gun__head">${icons[cls]}<b>${esc(d.label)}</b><span class="rar">${RARITY_LABEL[d.rarity]}</span></div>
          <div class="gun__bars">${bars}</div>
          <div class="gun__meta">${d.fireMode === 'burst' ? `burst ${d.burst}` : d.fireMode === 'auto' ? 'otomatis' : d.fireMode === 'projectile' ? 'ledakan area' : 'satu-satu'}${d.pellets ? ` · ${d.pellets} butir` : ''} · ${d.magazine} peluru</div>
          ${action}
        </li>`;
      }).join('');
      return `<h3 class="h3">${CLASS_LABEL[cls]}</h3><ul class="guns">${items}</ul>`;
    }).join('');

    gearList.innerHTML = `<ul class="guns">${GEAR_IDS.map((g) => {
      const d = GEAR[g];
      const owned = p.ownedGear.includes(g);
      const action = owned
        ? `<button class="btn btn--small" type="button" data-gear="${g}" ${lo.gear === g ? 'disabled' : ''}>${lo.gear === g ? 'Dibawa' : 'Bawa'}<span class="sr-only"> ${esc(d.label)}</span></button>`
        : `<button class="btn btn--small btn--primary" type="button" data-buygear="${g}" ${p.credits < d.price ? 'disabled' : ''}>Beli<span class="sr-only"> ${esc(d.label)}</span> · ${fmt(d.price)}<span class="sr-only"> kredit</span></button>`;
      return `<li class="gun" ${lo.gear === g ? 'data-equipped' : ''}>
        <div class="gun__head">${icons[g]}<b>${esc(d.label)}</b><span class="rar">${d.perGame} per main</span></div>
        <div class="gun__meta">${esc(d.hint)}</div>${action}</li>`;
    }).join('')}</ul>`;
  };

  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || b.disabled) return;
    let msg = '';
    if (b.dataset.buy) {
      const w = b.dataset.buy as WeaponId;
      if (buyWeapon(p, w)) {
        equipWeapon(p, slot, w);
        msg = `${WEAPONS[w].label} dibeli dan dipasang`;
      }
    } else if (b.dataset.equip) {
      equipWeapon(p, slot, b.dataset.equip as WeaponId);
      msg = `${WEAPONS[b.dataset.equip as WeaponId].label} di slot ${slot === 'primary' ? 1 : 2}`;
    } else if (b.dataset.buygear) {
      const g = b.dataset.buygear as keyof typeof GEAR;
      if (buyGear(p, g)) {
        equipGear(p, g);
        msg = `${GEAR[g].label} dibeli`;
      }
    } else if (b.dataset.gear) {
      equipGear(p, b.dataset.gear as keyof typeof GEAR);
    } else return;
    o.onChange(p);
    render(msg);
    // daftar dibangun ulang: kembalikan fokus ke tombol senjata yang sama (pengguna keyboard dan pembaca layar)
    const key = b.dataset.buy ?? b.dataset.equip, gkey = b.dataset.buygear ?? b.dataset.gear;
    const next = key
      ? root.querySelector<HTMLButtonElement>(`[data-equip="${key}"], [data-buy="${key}"]`)
      : root.querySelector<HTMLButtonElement>(`[data-gear="${gkey}"], [data-buygear="${gkey}"]`);
    (next && !next.disabled ? next : say as HTMLElement).focus({ preventScroll: true });
  });
  root.querySelectorAll<HTMLInputElement>('input[name=slot]').forEach((r) =>
    r.addEventListener('change', () => {
      slot = r.value as typeof slot;
      render();
    }),
  );
  on(root, '[data-a=back]', o.onBack);
  render();
  return root;
}

// ------------------------------------------------------------------ S13 Loker
export function lockerScreen(o: { progress: Progress; onChange: (p: Progress) => void; onOpened: (r: CrateReward) => void; onBack: () => void }) {
  const p = o.progress;
  const odds = CRATE_ODDS.map(([r, x]) => `${RARITY_LABEL[r]} ${Math.round(x * 100)}%`).join(' · ');
  const root = el(`
    <section class="screen" aria-labelledby="t-lock">
      <div class="panel panel--wide">
        <h2 class="h2" id="t-lock">Loker</h2>
        <div class="rank"></div>
        <div class="crate">
          <div class="crate__box" aria-hidden="true"></div>
          <p class="crate__count" aria-live="polite"></p>
          <button class="btn btn--primary btn--big" data-a="open" type="button">Buka peti</button>
          <p class="crate__result" role="status"></p>
          <small>Peti suplai didapat dari bermain (maks ${CRATES_PER_DAY} sehari), tidak pernah dijual. Peluang: ${odds}.
            Isi yang sudah kamu punya diganti kredit.</small>
        </div>
        <h3 class="h3">Jejak peluru</h3>
        <div class="cosm" data-kind="tracer" role="radiogroup" aria-label="Jejak peluru"></div>
        <h3 class="h3">Warna bidikan</h3>
        <div class="cosm" data-kind="reticle" role="radiogroup" aria-label="Warna bidikan"></div>
        <button class="btn btn--ghost" data-a="back" type="button">Kembali</button>
      </div>
    </section>`);
  const render = () => {
    const r = rankOf(p.mpWins);
    root.querySelector('.rank')!.innerHTML =
      `<span class="rank__badge">${esc(r.label)}</span><span>${p.mpWins} menang dari ${p.mpMatches} pertandingan bareng teman` +
      `${r.next ? ` · ${r.next.need} lagi menuju ${esc(r.next.label)}` : ''}</span><span>Kredit <b>${fmt(p.credits)}</b></span>`;
    root.querySelector('.crate__count')!.textContent = `${p.crates} peti`;
    root.querySelector<HTMLButtonElement>('[data-a=open]')!.disabled = p.crates <= 0;
    for (const kind of ['tracer', 'reticle'] as const) {
      const cur = kind === 'tracer' ? p.tracer : p.reticle;
      root.querySelector(`.cosm[data-kind=${kind}]`)!.innerHTML = COSMETICS.filter((c) => c.kind === kind).map((c) => {
        const owned = p.cosmetics.includes(c.id);
        return `<button type="button" class="swatch-btn" role="radio" aria-checked="${cur === c.id}" data-cos="${c.id}" data-rarity="${c.rarity}"
          ${owned ? '' : 'disabled'} style="--sw: var(--c-${c.token})">
          <i aria-hidden="true"></i><span>${esc(c.label)}</span><small>${owned ? RARITY_LABEL[c.rarity] : `Terkunci · ${RARITY_LABEL[c.rarity]}`}</small></button>`;
      }).join('');
    }
  };
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || b.disabled) return;
    if (b.dataset.a === 'open') {
      const res = openCrate(p);
      if (!res) return;
      const box = root.querySelector<HTMLElement>('.crate__box')!;
      box.dataset.rarity = res.rarity;
      box.removeAttribute('data-open');
      void box.offsetWidth;
      box.setAttribute('data-open', '');
      root.querySelector('.crate__result')!.textContent = res.cosmetic
        ? `${RARITY_LABEL[res.rarity]}: ${res.cosmetic.label}!`
        : `${RARITY_LABEL[res.rarity]}: sudah punya, jadi +${fmt(res.credits)} kredit`;
      o.onChange(p);
      o.onOpened(res);
      render();
    } else if (b.dataset.cos) {
      if (equipCosmetic(p, b.dataset.cos)) {
        o.onChange(p);
        render();
        root.querySelector<HTMLButtonElement>(`[data-cos="${b.dataset.cos}"]`)?.focus({ preventScroll: true });
      }
    }
  });
  on(root, '[data-a=back]', o.onBack);
  render();
  return root;
}
