// QC wajib IDN — gaya PIXEL ART RPG 32-bit 3/4 atas (template v5 LOOP: tanpa logo, frame akhir = frame awal)
// Pakai : NODE_PATH=$(npm root -g) node qc.js index_reel.html [folder_shots] [--step=0.25] [--strict]
// Lulus = 0 ERROR (exit 0). Screenshot + qc_report.json disimpan di folder_shots.
// Aturan pixel: skala layar maks 3x dan bulat; tanpa TAG; maks satu teks per adegan (CHIP/LB2/DLG).
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');

const pos = [], opt = {};
process.argv.slice(2).forEach(a => {
  if (a.startsWith('--')) { const [k, v] = a.slice(2).split('='); opt[k] = v === undefined ? true : v; } else pos.push(a);
});
const file = path.resolve(pos[0] || 'index_reel.html');
const out = pos[1] || 'qc_shots';
const STEP = parseFloat(opt.step || 0.25);
fs.mkdirSync(out, { recursive: true });

/* ====================== kode yang berjalan di dalam halaman ====================== */
async function pageQC(cfg) {
  const issues = [];
  const E = (t, type, msg) => issues.push({ sev: 'ERROR', t, type, msg });
  const Wn = (t, type, msg) => issues.push({ sev: 'WARN', t, type, msg });
  const SAFE = { x0: 162, x1: 918, y0: 288, y1: 1632 };
  const ix = (a, b, m) => { m = m || 0; const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return (w > m && h > m) ? w * h : 0; };
  const meta = {};

  /* ---------- 1. struktur & berkas ---------- */
  if (!(document.fonts && document.fonts.check('800 30px IU'))) E(0, 'FONT', 'font tertanam IU tidak termuat');
  if (typeof SPRITES === 'undefined' || typeof drawSprite !== 'function') E(0, 'TEMPLATE', 'bukan template pixel v4/v5');
  const au = document.getElementById('au');
  if (!au || !/^data:audio/.test(au.getAttribute('src') || '')) Wn(0, 'AUDIO', 'audio mix belum tertanam (src bukan data:audio) — wajib untuk file final');

  if (SCS.length !== NSC) E(0, 'STRUKTUR', `SCS punya ${SCS.length} elemen tetapi NSC=${NSC}`);
  if (SCS[0] !== 0) E(0, 'STRUKTUR', 'SCS[0] harus 0');
  for (let i = 1; i < SCS.length; i++) if (!(SCS[i] > SCS[i - 1])) E(0, 'STRUKTUR', `SCS tidak menaik di indeks ${i}`);
  if (typeof LOOP_X === 'undefined') E(0, 'STRUKTUR', 'LOOP_X tidak ada: bukan template v5 loop');
  if (typeof LOGO_T !== 'undefined' || document.getElementById('logo')) E(0, 'LOOP', 'logo/signature tidak boleh ada di struktur seamless loop (LOGO_T/#logo)');
  if (SCS[SCS.length - 1] > DUR - LOOP_X - 1.5) Wn(0, 'STRUKTUR', 'adegan terakhir kurang dari ' + (LOOP_X + 1.5).toFixed(1) + ' dtk sebelum DUR');
  let pb = -1;
  AL.forEach((s, i) => {
    if (!(s.b > s.a)) E(0, 'AL', `kalimat ${i + 1}: b <= a`);
    if (s.a < pb - 0.001) E(0, 'AL', `kalimat ${i + 1} mulai sebelum kalimat sebelumnya selesai`);
    pb = s.b;
    let pw = s.a - 0.001;
    s.words.forEach(w => { if (w.a < pw - 0.001 || w.b < w.a) E(0, 'AL', `kalimat ${i + 1} kata "${w.w}" tidak berurutan`); pw = w.b; });
    if (s.words.length && (Math.abs(s.words[0].a - s.a) > 0.05 || Math.abs(s.words[s.words.length - 1].b - s.b) > 0.05)) Wn(0, 'AL', `kalimat ${i + 1}: batas kata tidak rapat dengan batas kalimat`);
  });
  const last = AL[AL.length - 1];
  if (DUR < last.b - 0.01) E(0, 'DUR', `DUR=${DUR} lebih pendek dari akhir suara (${last.b}): suara terpotong`);
  if (DUR > last.b + 0.8) Wn(0, 'DUR', `DUR=${DUR}: ada ekor hening ${(DUR - last.b).toFixed(2)} dtk setelah suara; loop terasa berjeda (DUR sebaiknya = durasi audio, tanpa ekor)`);

  /* ---------- 2. instrumentasi ---------- */
  let REC = [], CURBG = null;
  const NAME = new Map(Object.entries(SPRITES).map(([k, v]) => [v, k]));
  const origDraw = window.drawSprite;
  window.drawSprite = function (ctx, sp, x, y, scale = 1, frame = 0, flip = false, alpha = 1) {
    if (ctx === G) {
      const u = CW / ctx.canvas.width, human = isHumanSprite(sp);
      const s = Math.min(scale, human ? Math.max(1, Math.floor(3 / Math.max(1, U || 3))) : 2);
      const bb = spriteBounds(sp), bx = flip ? sp.w - bb.x - bb.w : bb.x;
      REC.push({ n: NAME.get(sp) || '?', k: spKind(sp), al: alpha, scr: s * u, fl: !!flip, fr: frame,
        x: (x + bx * s) * u, y: (y + bb.y * s) * u, w: bb.w * s * u, h: bb.h * s * u });
    }
    return origDraw.apply(this, arguments);
  };
  Object.keys(BG).forEach(k => { const og = BG[k]; BG[k] = function () { CURBG = k; return og.apply(this, arguments); }; });
  const FRAME = [];
  const canv = items.filter(it => it.n.firstChild && it.n.firstChild.tagName === 'CANVAS');
  canv.forEach(it => {
    const o = it.tick;
    it.tick = function (lt, n, t) {
      REC = []; CURBG = null; o.apply(this, arguments);
      FRAME.push({ it, lt, t, sprites: REC, u: CW / n.firstChild.width, all: QCR.filter(r => r.k !== 'tag').map(r => Object.assign({}, r)), tags: QCR.filter(r => r.k === 'tag').map(r => { const u = CW / n.firstChild.width; return { x: r.x * u, y: r.y * u, w: r.w * u, h: r.h * u }; }), bg: CURBG, canvas: n.firstChild });
    };
  });
  meta.sceneCanvases = canv.length;

  const CHROME = [[11, 31, 58], [18, 48, 90], [15, 40, 71], [5, 30, 52]];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function pix(c) {
    const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data;
    let tr = 0, tn = 0; const band = (y0, y1) => { let r = 0, g = 0, b = 0, n = 0; for (let y = Math.floor(y0 * h); y < Math.floor(y1 * h); y += 4) for (let x = 0; x < w; x += 4) { const i = (y * w + x) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } return [r / n, g / n, b / n]; };
    for (let y = 0; y < h; y += 6) for (let x = 0; x < w; x += 6) { tn++; if (d[(y * w + x) * 4 + 3] < 250) tr++; }
    const GXN = 48, GYN = 50, sig = new Uint8Array(GXN * GYN * 3);
    for (let gy = 0; gy < GYN; gy++) for (let gx = 0; gx < GXN; gx++) { const i = (Math.min(h - 1, Math.floor((gy + .5) * h / GYN)) * w + Math.min(w - 1, Math.floor((gx + .5) * w / GXN))) * 4, j = (gy * GXN + gx) * 3; sig[j] = d[i]; sig[j + 1] = d[i + 1]; sig[j + 2] = d[i + 2]; }
    return { hole: tr / tn, top: band(0, .1), floor: band(.9, 1), sig };
  }

  /* ---------- 3. waktu sampel ---------- */
  const END = DUR - LOOP_X - .15;   // jendela crossfade loop diperiksa terpisah (bagian 7)
  const times = new Set(), wipeNear = t => { for (let i = 1; i < NSC; i++) if (Math.abs(t - SCS[i]) < .38) return true; return false; };
  for (let t = .4; t < END; t += cfg.step) times.add(+t.toFixed(2));
  for (let i = 0; i < NSC; i++) { const a = SCS[i], e = i < NSC - 1 ? SCS[i + 1] : DUR; [a + .7, (a + e) / 2, Math.min(e - .75, END)].forEach(t => times.add(+t.toFixed(2))); }
  const ts = [...times].filter(t => t > .35 && t < END && !wipeNear(t)).sort((a, b) => a - b);
  const sceneOf = t => { let k = 0; for (let i = 0; i < NSC; i++) if (t >= SCS[i]) k = i; return k; };
  const SCN = {}, TXT_IT = {};
  const sx = (it, r) => ({ k: r.k, x: it.x + r.x, y: it.y + r.y, w: r.w, h: r.h });

  /* ---------- 4. pemeriksaan per sampel ---------- */
  for (const t of ts) {
    FRAME.length = 0;
    try { renderFrame(t); } catch (e) { E(t, 'ERROR SKRIP', String(e.message || e)); continue; }
    const sr = stage.getBoundingClientRect(), sc = sr.width / W;
    const rel = r => ({ x: (r.left - sr.left) / sc, y: (r.top - sr.top) / sc, w: r.width / sc, h: r.height / sc });
    const rg = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };

    /* teks DOM */
    const texts = [];
    for (const it of items) {
      const n = it.n; if (n.style.display === 'none') continue;
      if (t < it.a + it.di + .05 || t > it.b - it.dd - .05) continue;
      n.querySelectorAll('.fit,.dlg-t').forEach(el => {
        const tr = rel(rg(el)), nr = rel(n.getBoundingClientRect()), txt = el.textContent.trim(); if (!txt || tr.w < 1) return;
        if (tr.x < nr.x - 2 || tr.x + tr.w > nr.x + nr.w + 2) E(t, 'TEKS KELUAR KOTAK', `"${txt}" melebihi kotaknya`);
        if (tr.x < SAFE.x0 - 2 || tr.x + tr.w > SAFE.x1 + 2 || tr.y < SAFE.y0 - 2 || tr.y + tr.h > SAFE.y1 + 2) E(t, 'DI LUAR AREA AMAN', `"${txt}"`);
        texts.push({ r: tr, txt, it });
      });
    }
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (ix(texts[i].r, texts[j].r, 2)) E(t, 'TEKS BERTABRAKAN', `"${texts[i].txt}" x "${texts[j].txt}"`);

    /* tiap kanvas adegan */
    const sceneIdx = sceneOf(t);
    texts.forEach(x => (TXT_IT[sceneIdx] = TXT_IT[sceneIdx] || new Map()).set(x.it, x.txt));
    for (const f of FRAME) {
      const it = { x: CX, y: CY }, CW_ = CW, CH_ = CNV, S = SCN[sceneIdx] = SCN[sceneIdx] || { bgs: new Set(), sigs: [], sprites: 0, noBG: 0, mot: {} };
      if (f.bg) S.bgs.add(f.bg); else S.noBG++;
      const boxes = [];
      for (const r of f.sprites) {
        if (r.al !== undefined && r.al < .5) continue;
        if (r.scr > 3.001) E(f.t, 'SKALA > 3x', `${r.n} tampil ${r.scr.toFixed(2)}x di layar (maks 3x, pakai s:1)`);
        else if (Math.abs(r.scr - Math.round(r.scr)) > .01) Wn(f.t, 'SKALA TIDAK BULAT', `${r.n} ${r.scr.toFixed(2)}x: pixel bisa pecah`);
        if (r.n === 'orang_balik_layar') Wn(f.t, 'SPRITE ANONIM', '"orang_balik_layar" hanya untuk pihak yang anonim di naskah');
        S.sprites++;
        boxes.push(r);
      }
      /* tokoh manusia wajib bergerak (posisi/arah/frame berubah antar sampel dalam adegan) */
      { const cnt = {}; f.sprites.filter(r => r.k === 'char' && !(r.al !== undefined && r.al < .5)).forEach(r => {
          const key = r.n + '#' + (cnt[r.n] = (cnt[r.n] || 0) + 1), m = S.mot[key] = S.mot[key] || { n: 0, set: new Set() };
          m.n++; m.set.add(`${Math.round(r.x)},${Math.round(r.y)},${r.fl},${r.fr}`); }); }
      if (f.tags.length) E(f.t, 'TAG DILARANG', 'tanpa label/TAG di atas karakter atau aset');
      /* kedalaman 3/4: yang kakinya lebih bawah harus digambar belakangan */
      const ch = boxes.filter(b => b.k === 'char');
      for (let i = 0; i < ch.length; i++) for (let j = i + 1; j < ch.length; j++) if (ix(ch[i], ch[j], 3) && ch[i].y + ch[i].h > ch[j].y + ch[j].h + 6) Wn(f.t, 'URUTAN KEDALAMAN', `${ch[j].n} (di belakang) menimpa ${ch[i].n}`);
      const G2 = boxes.map(b => sx(it, b)), names = boxes.map(b => b.n);
      /* terpotong tepi kanvas (kotak terlihat) */
      boxes.forEach((b, i) => {
        if (b.k === 'bg' || VEHICLES.has(b.n)) return;   // gedung/kendaraan boleh masuk-keluar kanvas
        const cut = Math.max(0, -b.x) + Math.max(0, b.x + b.w - CW_) + Math.max(0, -b.y) + Math.max(0, b.y + b.h - CH_);
        if (cut > 4) E(f.t, 'ILUSTRASI TERPOTONG', `${names[i]} keluar kanvas ±${Math.round(cut)} px`);
      });
      /* tumpang tindih antar-elemen: urutan gambar = urutan QCR (yang belakangan menutupi yang lebih awal) */
      const AL_ = f.all.map(r => ({ k: r.k, n: r.n || r.k, x: CX + r.x * f.u, y: CY + r.y * f.u, w: r.w * f.u, h: r.h * f.u }));
      const isP = k => k === 'prop' || k === 'stage' || k === 'podium', area = r => Math.max(1, r.w * r.h);
      for (let i = 0; i < AL_.length; i++) for (let j = i + 1; j < AL_.length; j++) {
        const a = AL_[i], b = AL_[j], ov = ix(a, b, 2); if (!ov) continue;
        const pa = isP(a.k), pb = isP(b.k), nm = `${a.n} x ${b.n}`;
        if (a.k === 'overflow' || b.k === 'overflow') continue;
        if (a.k === 'card' || b.k === 'card') {
          if (a.k === 'card' && b.k === 'card') { if (ov > 2 * f.u * f.u) E(f.t, 'KARTU BERTUMPUK', nm); }
          else { const o2 = a.k === 'card' ? b : a, fr = ov / area(o2); if (fr > .03) E(f.t, a.k === 'card' ? 'ILUSTRASI MENUTUPI KARTU' : 'KARTU MENUTUPI ILUSTRASI', `${nm} ${Math.round(fr * 100)}%`); }
        } else if (pa && pb) {
          const [st, pd] = a.k === 'stage' && b.k === 'podium' ? [a, b] : (b.k === 'stage' && a.k === 'podium' ? [b, a] : [null, null]);
          if (st && pd && pd.x >= st.x - 3 && pd.x + pd.w <= st.x + st.w + 3 && pd.y + pd.h <= st.y + st.h + 3) continue;   // podium di atas panggung = sah
          if (ov > 4 * f.u * f.u) E(f.t, 'PROPERTI BERTUMPUK', `${nm}: meja/panggung/kursi/lemari/pohon tidak boleh saling menumpuk`);
        } else if (pa || pb) {
          const spr = pa ? b : a, prop = pa ? a : b, propLater = (pb && !pa);
          if (propLater) { const fr = ov / area(spr); if (fr > .5) E(f.t, 'PROPERTI MENUTUPI ILUSTRASI', `${prop.n} menutupi ${spr.n} ${Math.round(fr * 100)}% (urutan gambar: properti depan setelah tokoh)`); else if (fr > .2) Wn(f.t, 'PROPERTI MENUTUPI ILUSTRASI', `${prop.n} menutupi ${spr.n} ${Math.round(fr * 100)}%`); }
          else if (spr.k === 'char' && ov / area(prop) > .6 && prop.k !== 'prop') Wn(f.t, 'TOKOH DI ATAS PROPERTI', `${spr.n} berdiri menutupi ${prop.n}`);
        } else {
          const mn = Math.min(area(a), area(b)), fr = ov / mn, cover = ov / area(a);   // a lebih belakang, b lebih depan
          if (a.k === 'char' && b.k === 'char') { if (fr > .15) E(f.t, 'TOKOH BERTUMPUK', `${nm} ${Math.round(fr * 100)}% (>15%)`); else if (fr > .05) Wn(f.t, 'TOKOH BERDEMPETAN', `${nm} ${Math.round(fr * 100)}%`); }
          else if (a.k === 'bg' && b.k === 'bg') { if (fr > .1) E(f.t, 'OBJEK BERTUMPUK', `${nm} ${Math.round(fr * 100)}% (>10%)`); }
          else if (a.k === 'bg') { if (b.k !== 'bg' && cover > .4) Wn(f.t, 'LATAR BESAR TERTUTUP', `${b.n} menutupi ${a.n} ${Math.round(cover * 100)}%`); }
          else if (b.k === 'bg') { if (ov / area(a) > .2) E(f.t, 'MENUTUPI ILUSTRASI', `${b.n} menutupi ${a.n} ${Math.round(ov / area(a) * 100)}%`); }
          else if (cover > .2 || fr > .1) E(f.t, 'MENUTUPI ILUSTRASI', `${b.n} menutupi ${a.n} ${Math.round(Math.max(cover, fr) * 100)}% (maks 10-20%)`);
        }
      }
      AL_.filter(r => r.k === 'overflow').forEach(r => E(f.t, 'TEKS KARTU KELUAR', `"${r.n}" lebih lebar dari kartunya`));
      /* kotak dialog (DLG) tidak boleh menutupi tokoh/benda/kartu */
      texts.forEach(x => { if (x.it.n.querySelector('.dlg-t')) { const bb = rel(x.it.n.getBoundingClientRect()); AL_.forEach(b => { if (b.k !== 'overflow' && ix(bb, b, 3)) E(f.t, 'DIALOG MENUTUPI ILUSTRASI', `kotak dialog menimpa ${b.n}`); }); } });
      /* teks DOM menutupi ilustrasi */
      texts.forEach(x => G2.forEach((b, i) => { if (b.k !== 'bg' && ix(x.r, b, 3)) E(f.t, 'TEKS MENUTUPI ILUSTRASI', `"${x.txt}" menimpa ${names[i]}`); }));

      /* piksel: latar penuh, bukan warna chrome, motion */
      const p = pix(f.canvas);
      if (p.hole > .01) E(f.t, 'LATAR TIDAK PENUH', `${(p.hole * 100).toFixed(1)}% piksel kanvas transparan — BG.* harus menutup seluruh kanvas`);
      if (f.bg !== 'peta' && CHROME.some(c => dist(p.top, c) < 45)) E(f.t, 'LATAR NAVY', 'bagian atas latar adegan berwarna navy/chrome (latar adegan harus berwarna terang/hangat)');
      if (f.bg !== 'peta' && CHROME.some(c => dist(p.floor, c) < 45)) E(f.t, 'LANTAI NAVY', 'bagian bawah latar adegan berwarna navy/chrome');
      S.sigs.push({ t: f.t, sig: p.sig, top: p.top });
    }
  }

  /* ---------- 5. pemeriksaan per adegan ---------- */
  let prev = null;
  for (let i = 0; i < NSC; i++) {
    const S = SCN[i]; if (!S) { E(SCS[i], 'ADEGAN', `adegan ${i + 1} tidak punya kanvas yang bisa diperiksa`); continue; }
    const tag = `adegan ${i + 1}`;
    if (TXT_IT[i]) { const its = [...TXT_IT[i].keys()], hasDlg = its.some(it => it.n.querySelector('.dlg-t'));
      if (its.length > 2 || (its.length > 1 && hasDlg)) E(SCS[i], 'TEKS LEBIH DARI SATU', `${tag}: ${[...TXT_IT[i].values()].join(' | ')} (maks CHIP + LB2; DLG berdiri sendiri)`); }
    (TXT_IT[i] ? [...TXT_IT[i].values()] : []).forEach(x => { const n = x.split(/\s+/).length; if (n < 3 || n > 5) Wn(SCS[i], 'PANJANG TEKS', `"${x}" ${n} kata (aturan 3–5)`); });
    for (const [k, m] of Object.entries(S.mot)) if (m.n >= 3 && m.set.size < 2) E(SCS[i], 'SPRITE DIAM', `${tag}: ${k.split('#')[0]} tidak bergerak/berbalik/berganti frame sama sekali (tokoh manusia wajib bergerak)`);
    if (!S.bgs.size) Wn(SCS[i], 'LATAR', `${tag}: tidak memanggil BG.* (preset latar). Pastikan latar berwarna dan berbeda dari adegan tetangga`);
    if (S.sprites === 0) Wn(SCS[i], 'ILUSTRASI', `${tag}: tidak ada sprite library (hanya latar/procedural)`);
    let mx = 0; for (let a = 1; a < S.sigs.length; a++) { let s = 0; const A = S.sigs[a].sig, B = S.sigs[a - 1].sig; for (let q = 0; q < A.length; q++) s += Math.abs(A[q] - B[q]); mx = Math.max(mx, s / A.length); }
    if (S.sigs.length > 2) { if (mx < .02) E(SCS[i], 'ADEGAN DIAM', `${tag}: tidak ada gerakan antar sampel (selisih ${mx.toFixed(3)})`); else if (mx < .25) Wn(SCS[i], 'GERAKAN LEMAH', `${tag}: gerakan sangat kecil (selisih ${mx.toFixed(2)}); tambahkan elemen bergerak sesuai narasi`); }
    if (prev) {
      const same = [...S.bgs].filter(b => prev.S.bgs.has(b));
      if (same.length) E(SCS[i], 'LATAR SAMA BERURUTAN', `adegan ${prev.i + 1} dan ${i + 1} memakai BG.${same[0]}`);
      else {
        const A = prev.S.sigs[Math.floor(prev.S.sigs.length / 2)], B = S.sigs[Math.floor(S.sigs.length / 2)];
        if (A && B) { const d = dist(A.top, B.top); if (d < 14) Wn(SCS[i], 'LATAR MIRIP', `warna latar adegan ${prev.i + 1} dan ${i + 1} hampir sama (jarak ${d.toFixed(0)})`); }
      }
    }
    prev = { i, S };
  }

  /* ---------- 6. caption ---------- */
  CAP.forEach(g => {
    const t = (g.a + g.b) / 2; renderFrame(t);
    const cw = capEl.querySelector('.cw'); if (!cw) return;
    const tr = rg2(cw), cr = capEl.getBoundingClientRect();
    if (tr.left < cr.left + 8 || tr.right > cr.right - 8) E(t, 'CAPTION KELUAR KOTAK', '"' + g.map(w => w.w).join(' ') + '"');
    const fsz = parseFloat(cw.style.fontSize); if (fsz < 32) Wn(t, 'CAPTION KECIL', `font ${fsz}px untuk "${g.map(w => w.w).join(' ')}" (pecah grup)`);
  });
  function rg2(el) { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); }

  /* ---------- 7. loop mulus: frame akhir == frame awal ---------- */
  try {
    FRAME.length = 0; renderFrame(DUR); const endF = FRAME[FRAME.length - 1];
    FRAME.length = 0; renderFrame(0); const stF = FRAME[0];
    if (!endF || !stF || Math.abs(endF.it.a - (DUR - LOOP_X)) > .01) E(DUR, 'LOOP', 'salinan pre-roll adegan 1 (blok LOOP SEAMLESS) tidak ditemukan di akhir video');
    else {
      const A = pix(endF.canvas).sig, B = pix(stF.canvas).sig; let d = 0; for (let q = 0; q < A.length; q++) d += Math.abs(A[q] - B[q]); d /= A.length;
      meta.loopDiff = +d.toFixed(3);
      if (parseFloat(endF.it.n.style.opacity) < .99) E(DUR, 'LOOP', 'adegan 1 belum 100% terlihat di frame terakhir (crossfade tidak selesai)');
      const raw = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const endRaw = raw(endF.canvas);
      FRAME.length = 0; renderFrame(DUR - 1 / 30); const prF = FRAME[FRAME.length - 1];
      if (prF) { const P = raw(prF.canvas); let ch = 0, tot = P.length / 4; for (let q = 0; q < P.length; q += 4) if (Math.abs(P[q] - endRaw[q]) + Math.abs(P[q + 1] - endRaw[q + 1]) + Math.abs(P[q + 2] - endRaw[q + 2]) > 30) ch++;
        meta.loopStep = +(ch / tot * 100).toFixed(2);
        if (ch / tot > .005) E(DUR - 1 / 30, 'LOOP TIDAK MULUS', `adegan 1 melompat di sambungan loop (${(ch / tot * 100).toFixed(1)}% piksel berubah dalam 1 frame): waktu negatif (pre-roll) harus kontinu dengan t=0`); }
      if (d > 1.5) E(DUR, 'LOOP TIDAK MULUS', `frame terakhir berbeda dari frame pertama (selisih ${d.toFixed(2)}); adegan 1 harus deterministik terhadap lt/t dan boleh digambar pada waktu negatif`);
    }
    renderFrame(DUR - .2);
    for (const it of items) { if (it.n.style.display === 'none') continue; if (parseFloat(it.n.style.opacity || 1) < .2) continue;
      it.n.querySelectorAll('.fit,.dlg-t').forEach(el => { if (el.closest('#stage') && el.textContent.trim() && it.n !== capEl) Wn(DUR - .2, 'TEKS DI AKHIR LOOP', `"${el.textContent.trim()}" masih tampil saat crossfade ke adegan 1`); }); }
    if (SC.first && FRAME.length) { /* adegan 1 digambar pada waktu negatif tanpa error */ }
  } catch (e) { E(DUR, 'LOOP', String(e.message || e)); }

  meta.samples = ts.length;
  return { issues, meta };
}

/* ====================== runner ====================== */
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  const pageErrs = [];
  p.on('pageerror', e => pageErrs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') pageErrs.push('console: ' + m.text()); });
  await p.goto('file://' + file + '?render');
  await p.evaluate(() => document.fonts.load('800 30px IU'));
  await p.waitForTimeout(800);
  let res;
  try { res = await p.evaluate(pageQC, { step: STEP }); }
  catch (e) { console.log('QC GAGAL DIJALANKAN:', e.message); await b.close(); process.exit(2); }
  pageErrs.forEach(m => res.issues.push({ sev: 'ERROR', t: 0, type: 'HALAMAN', msg: m }));

  const sc = await p.evaluate(() => ({ S: SCS, N: NSC, X: LOOP_X, D: DUR }));
  const shots = [];
  for (let i = 0; i < sc.N; i++) { const a = sc.S[i], e = i < sc.N - 1 ? sc.S[i + 1] : sc.D; shots.push(a + .7, (a + e) / 2, Math.min(e - .7, sc.D - sc.X - .2)); if (i > 0) shots.push(a); }
  shots.push(sc.D - sc.X / 2, sc.D);
  for (const t of [...new Set(shots.map(x => +x.toFixed(2)))].sort((x, y) => x - y)) {
    await p.evaluate(t => renderFrame(t), t); await p.waitForTimeout(40);
    await p.screenshot({ path: `${out}/t_${t.toFixed(2)}.png` });
  }
  await b.close();

  const map = new Map();
  for (const i of res.issues) { const k = i.sev + '|' + i.type + '|' + i.msg; const m = map.get(k) || { sev: i.sev, type: i.type, msg: i.msg, t: [] }; m.t.push(i.t); map.set(k, m); }
  const list = [...map.values()].sort((a, b) => (a.sev === b.sev ? a.t[0] - b.t[0] : a.sev === 'ERROR' ? -1 : 1));
  const errs = list.filter(i => i.sev === 'ERROR'), warns = list.filter(i => i.sev === 'WARN');
  const fmt = i => { const u = [...new Set(i.t)]; return `  [t=${u[0]}s${u.length > 1 ? ' +' + (u.length - 1) + ' sampel' : ''}] ${i.type}: ${i.msg}`; };
  console.log(`QC pixel: ${res.meta.samples} sampel, ${res.meta.sceneCanvases} kanvas adegan` + (res.meta.loopDiff !== undefined ? `, selisih frame akhir-awal=${res.meta.loopDiff}, lompatan 1 frame=${res.meta.loopStep}%` : ''));
  if (warns.length) { console.log(`PERINGATAN (${warns.length}) — periksa visual:`); warns.forEach(i => console.log(fmt(i))); }
  fs.writeFileSync(`${out}/qc_report.json`, JSON.stringify({ file, meta: res.meta, errors: errs, warnings: warns }, null, 1));
  if (!errs.length && !(opt.strict && warns.length)) { console.log('QC LULUS: 0 masalah' + (warns.length ? ` (${warns.length} peringatan)` : '')); process.exit(0); }
  console.log(`QC GAGAL: ${errs.length} masalah` + (opt.strict ? ` + ${warns.length} peringatan (--strict)` : '')); errs.forEach(i => console.log(fmt(i)));
  process.exit(1);
})();
