import { describe, expect, it } from 'vitest';
import { angDiff, headingFromOrientation, norm360 } from '../../src/mp/compass';
import { assign, bearingOf, ID, score, type Candidate, type Memory } from '../../src/mp/identify';
import { rgbToLab } from '../../src/mp/color-sig';
import { parseClientMsg } from '../../src/mp/protocol';

const red = rgbToLab(200, 40, 45), blue = rgbToLab(40, 80, 190), black = rgbToLab(30, 30, 32);

describe('kompas', () => {
  it('HP tegak: alpha absolut → arah kamera belakang (0 utara, 90 timur)', () => {
    expect(headingFromOrientation(0, 90, 0)).toBeCloseTo(0, 5);
    // alpha naik = HP berputar berlawanan jarum jam (dilihat dari atas) → menghadap barat
    expect(headingFromOrientation(90, 90, 0)).toBeCloseTo(270, 5);
    expect(headingFromOrientation(270, 90, 0)).toBeCloseTo(90, 5);
    expect(headingFromOrientation(180, 90, 0)).toBeCloseTo(180, 5);
    // sedikit menunduk/mendongak tidak mengubah arah
    expect(headingFromOrientation(270, 70, 0)).toBeCloseTo(90, 5);
    expect(headingFromOrientation(270, 110, 0)).toBeCloseTo(90, 5);
  });

  it('selisih sudut melewati utara', () => {
    expect(angDiff(350, 10)).toBe(20);
    expect(angDiff(10, 350)).toBe(20);
    expect(angDiff(0, 180)).toBe(180);
    expect(norm360(-30)).toBe(330);
  });

  it('arah orang di gambar: kompas + sudut dari tengah frame', () => {
    expect(bearingOf(null, 0.5, 1280, 720, 65)).toBeNull();
    expect(bearingOf(100, 0.5, 1280, 720, 65)).toBeCloseTo(100, 5);
    // tepi kanan frame lanskap = setengah FOV sisi panjang
    expect(bearingOf(100, 1, 1280, 720, 65)).toBeCloseTo(132.5, 5);
    expect(bearingOf(10, 0, 1280, 720, 65)).toBeCloseTo(337.5, 5);
  });

  it('pesan arah dari jaringan divalidasi', () => {
    expect(parseClientMsg({ t: 'heading', h: 370 })).toEqual({ t: 'heading', h: 10 });
    expect(parseClientMsg({ t: 'heading', h: null })).toEqual({ t: 'heading', h: null });
    expect(parseClientMsg({ t: 'heading', h: 'utara' })).toBeNull();
    expect(parseClientMsg({ t: 'heading', h: Infinity })).toBeNull();
  });
});

const cand = (id: string, sig = red, heading: number | null = null): Candidate => ({ id, sig, heading });
const none = new Map<string, Memory>();

describe('mengenali pemain', () => {
  it('tanpa kompas: sama seperti hanya warna baju', () => {
    const r = assign([{ key: 0, seen: rgbToLab(170, 35, 40), bearing: null }], [cand('r', red), cand('b', blue)], none, 0);
    expect(r.get(0)).toMatchObject({ kind: 'match', id: 'r' });
    const y = assign([{ key: 0, seen: rgbToLab(240, 230, 60), bearing: null }], [cand('r', red), cand('b', blue)], none, 0);
    expect(y.get(0)?.kind).toBe('none');
    const same = assign([{ key: 0, seen: red, bearing: null }], [cand('a', red), cand('b', red)], none, 0);
    expect(same.get(0)?.kind).toBe('ambiguous');
  });

  it('baju sama warna: yang sedang menghadap balik ke penembak yang dipilih', () => {
    // penembak melihat orang di arah 0°; B menghadap 180° (ke arah penembak), C menghadap 90°
    const r = assign([{ key: 0, seen: red, bearing: 0 }], [cand('B', red, 180), cand('C', red, 90)], none, 0);
    expect(r.get(0)).toMatchObject({ kind: 'match', id: 'B' });
  });

  it('baju sama warna: ingatan arah memisahkan dua orang', () => {
    const mem = new Map<string, Memory>([['B', { bearing: 300, at: 0 }], ['C', { bearing: 40, at: 0 }]]);
    const r = assign([{ key: 0, seen: red, bearing: 45 }], [cand('B'), cand('C')], mem, 1500);
    expect(r.get(0)).toMatchObject({ kind: 'match', id: 'C' });
    // ingatan basi tidak dipakai
    const old = assign([{ key: 0, seen: red, bearing: 45 }], [cand('B'), cand('C')], mem, ID.memMaxAgeMs + 1);
    expect(old.get(0)?.kind).toBe('ambiguous');
  });

  it('dua orang di layar: satu orang satu pemain', () => {
    // orang kiri jelas biru (B); orang kanan merah pudar, mirip A dan C → bukan B, dan C menghadap balik
    const r = assign(
      [{ key: 0, seen: blue, bearing: 350 }, { key: 1, seen: rgbToLab(185, 45, 50), bearing: 10 }],
      [cand('A', red, 90), cand('B', blue, 170), cand('C', rgbToLab(190, 40, 50), 190)],
      none, 0,
    );
    expect(r.get(0)).toMatchObject({ kind: 'match', id: 'B' });
    expect(r.get(1)).toMatchObject({ kind: 'match', id: 'C' });
  });

  it('warna jelas tetap menang atas petunjuk arah yang lemah', () => {
    // C menghadap balik, tapi bajunya biru sementara yang terlihat hitam
    const r = assign([{ key: 0, seen: black, bearing: 0 }], [cand('B', black, 90), cand('C', blue, 180)], none, 0);
    expect(r.get(0)).toMatchObject({ kind: 'match', id: 'B' });
  });

  it('satu lawan: selalu dia; tanpa lawan: tidak ada', () => {
    expect(assign([{ key: 0, seen: null, bearing: null }], [cand('x')], none, 0).get(0)).toMatchObject({ kind: 'match', id: 'x' });
    expect(assign([{ key: 0, seen: null, bearing: null }], [], none, 0).get(0)?.kind).toBe('none');
  });

  it('satu lawan: warna jelas lain bukan dia, kecuali kompas lawan menghadap balik', () => {
    const skin = rgbToLab(205, 150, 120);
    // berdua, lawan berbaju merah; yang terlihat tidak berbaju
    expect(assign([{ key: 0, seen: skin, bearing: null }], [cand('x', red)], none, 0).get(0)?.kind).toBe('none');
    // warna mirip: tetap dia (cahaya berbeda)
    expect(assign([{ key: 0, seen: rgbToLab(170, 50, 50), bearing: null }], [cand('x', red)], none, 0).get(0)).toMatchObject({ kind: 'match', id: 'x' });
    // warna lain, tapi lawan menghadap tepat ke penembak: percaya kompas
    expect(assign([{ key: 0, seen: skin, bearing: 90 }], [cand('x', red, 270)], none, 0).get(0)).toMatchObject({ kind: 'match', id: 'x' });
    expect(assign([{ key: 0, seen: skin, bearing: 90 }], [cand('x', red, 180)], none, 0).get(0)?.kind).toBe('none');
  });

  it('HP dipinjam untuk menembak pemiliknya: tidak dihitung kena lawan', () => {
    // pemilik HP berbaju biru, lawan berbaju hitam; yang terlihat berbaju biru
    const r = assign([{ key: 0, seen: blue, bearing: null }], [cand('lawan', black)], none, 0, blue);
    expect(r.get(0)?.kind).toBe('none');
    // dengan banyak lawan juga
    const r2 = assign([{ key: 0, seen: blue, bearing: null }], [cand('a', black), cand('b', red)], none, 0, blue);
    expect(r2.get(0)?.kind).toBe('none');
    // warna sama dengan lawan: tidak bisa dibedakan, tetap dihitung kena lawan
    expect(assign([{ key: 0, seen: blue, bearing: null }], [cand('lawan', blue)], none, 0, blue).get(0)).toMatchObject({ kind: 'match' });
  });

  it('skor: petunjuk yang tidak ada netral untuk semua kandidat', () => {
    const s = { key: 0, seen: null, bearing: null };
    expect(score(s, cand('a'), undefined, 0).total).toBe(score(s, cand('b', blue, 10), undefined, 0).total);
  });
});
