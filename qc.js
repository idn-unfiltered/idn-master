// QC wajib IDN — gaya VEKTOR (template v3 + library chibi vector) — rev. Des 2026
// Pakai : node qc.js index_reel.html [folder_shots] [--step=0.25] [--strict]
//         (Playwright global: NODE_PATH=$(npm root -g) node qc.js ...)
// Hasil : QC LULUS (exit 0) bila 0 ERROR. WARN tidak menggagalkan (kecuali --strict).
//         Menyimpan screenshot awal/tengah/akhir tiap adegan + qc_report.json di folder_shots.
// Berdiri sendiri: TIDAK memakai fungsi QC() bawaan template (usang, jangan dipakai).
// Pemeriksaan:
//  - menunggu sprite SVG selesai diraster (VREADY); sprite belum siap = ERROR
//  - kotak tokoh/objek diukur dari PIKSEL TERLIHAT sprite (alpha), bukan kotak viewBox penuh
//  - setiap kanvas adegan dilacak sendiri
//  - latar: BG.* tidak sama di dua adegan berurutan, latar penuh, bukan navy/chrome, adegan bergerak
//  - sprite terlarang, struktur timeline (AL, SCS, LOGO_T, DUR), font, audio, pusat logo (x = 540)
// Rev. Des 2026: WARN "PECI = PRESIDEN" dihapus (aturan ditegakkan lewat SIL('presiden')).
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
  if (typeof VREADY !== 'undefined') await VREADY;
  const bad = VEC.S.filter(s => !VIMG[s.n] || !VIMG[s.n].ok).map(s => s.n);
  if (bad.length) E(0, 'SPRITE GAGAL DIRASTER', bad.slice(0, 6).join(', ') + (bad.length > 6 ? ' …' : ''));
  const au = document.getElementById('au');
  if (!au || !/^data:audio/.test(au.getAttribute('src') || '')) Wn(0, 'AUDIO', 'audio mix belum tertanam (src bukan data:audio) — wajib untuk file final');

  if (SCS.length !== NSC) E(0, 'STRUKTUR', `SCS punya ${SCS.length} elemen tetapi NSC=${NSC}`);
  if (SCS[0] !== 0) E(0, 'STRUKTUR', 'SCS[0] harus 0');
  for (let i = 1; i < SCS.length; i++) if (!(SCS[i] > SCS[i - 1])) E(0, 'STRUKTUR', `SCS tidak menaik di indeks ${i}`);
  if (Math.abs(SCS[SCS.length - 1] - LOGO_T) > 0.001) E(0, 'STRUKTUR', 'elemen terakhir SCS harus = LOGO_T');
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
  if (Math.abs(last.a - LOGO_T) > 0.35) Wn(0, 'LOGO_T', `LOGO_T=${LOGO_T} berbeda ${(LOGO_T - last.a).toFixed(2)} dtk dari awal kalimat penutup (${last.a})`);
  if (DUR < last.b + 0.4 || DUR > last.b + 1.6) Wn(0, 'DUR', `DUR=${DUR} sebaiknya = akhir suara (${last.b}) + 0,5–1,5 dtk`);

  /* ---------- 2. instrumentasi ---------- */
  const TB = {};
  function tight(n) {            // kotak piksel terlihat (alpha>60, mengabaikan bayangan tipis) dalam satuan sprite
    if (TB[n]) return TB[n];
    const m = VIMG[n]; if (!m || !m.ok) return null;
    const sp = m.sp, K = 2, w = sp.w * K, h = sp.h * K, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.drawImage(m.im, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) if (d[(yy * w + xx) * 4 + 3] > 60) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
    return TB[n] = x1 < 0 ? { x0: 0, y0: 0, x1: sp.w, y1: sp.h } : { x0: x0 / K, y0: y0 / K, x1: (x1 + 1) / K, y1: (y1 + 1) / K };
  }
  let REC = [], CURBG = null;
  const origTS = window.TS;
  window.TS = function (n, cx, t, o) {
    const r = origTS.apply(this, arguments);
    const m = VIMG[n], sp = m.sp, tb = tight(n), s = r.w / sp.w;
    const rec = { n, k: CATK[n], ok: m.ok, al: o && o.al, s };
    if (tb && s > 0.01) {
      const fl = o && o.flip;
      const xa = fl ? r.x + (sp.w - tb.x1) * s : r.x + tb.x0 * s, xb = fl ? r.x + (sp.w - tb.x0) * s : r.x + tb.x1 * s;
      Object.assign(rec, { x: xa, y: r.y + tb.y0 * s, w: xb - xa, h: (tb.y1 - tb.y0) * s });
    } else rec.skip = true;
    REC.push(rec); return r;
  };
  Object.keys(BG).forEach(k => { const og = BG[k]; BG[k] = function () { CURBG = k; return og.apply(this, arguments); }; });
  const FRAME = [];
  const canv = items.filter(it => it.n.firstChild && it.n.firstChild.tagName === 'CANVAS');
  canv.forEach(it => {
    const o = it.tick;
    it.tick = function (lt, n, t) {
      REC = []; CURBG = null; o.apply(this, arguments);
      FRAME.push({ it, lt, t, sprites: REC, tags: QCR.filter(r => r.k === 'tag').map(r => Object.assign({}, r)), bg: CURBG, canvas: n.firstChild });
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
  const times = new Set(), wipeNear = t => { for (let i = 1; i < NSC - 1; i++) if (Math.abs(t - SCS[i]) < .38) return true; return false; };
  for (let t = .4; t < LOGO_T - .4; t += cfg.step) times.add(+t.toFixed(2));
  for (let i = 0; i < NSC - 1; i++) { const a = SCS[i], e = SCS[i + 1]; [a + .7, (a + e) / 2, e - .75].forEach(t => times.add(+t.toFixed(2))); }
  const ts = [...times].filter(t => t > .35 && t < LOGO_T - .4 && !wipeNear(t)).sort((a, b) => a - b);
  const sceneOf = t => { let k = 0; for (let i = 0; i < NSC - 1; i++) if (t >= SCS[i]) k = i; return k; };
  const SCN = {};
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
      n.querySelectorAll('.fit').forEach(el => {
        const tr = rel(rg(el)), nr = rel(n.getBoundingClientRect()), txt = el.textContent.trim(); if (!txt || tr.w < 1) return;
        if (tr.x < nr.x - 2 || tr.x + tr.w > nr.x + nr.w + 2) E(t, 'TEKS KELUAR KOTAK', `"${txt}" melebihi kotaknya`);
        if (tr.x < SAFE.x0 - 2 || tr.x + tr.w > SAFE.x1 + 2 || tr.y < SAFE.y0 - 2 || tr.y + tr.h > SAFE.y1 + 2) E(t, 'DI LUAR AREA AMAN', `"${txt}"`);
        texts.push({ r: tr, txt });
      });
    }
    for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (ix(texts[i].r, texts[j].r, 2)) E(t, 'TEKS BERTABRAKAN', `"${texts[i].txt}" x "${texts[j].txt}"`);

    /* tiap kanvas adegan */
    const sceneIdx = sceneOf(t);
    for (const f of FRAME) {
      const it = { x: CX, y: CY }, CW_ = VW, CH_ = VH, S = SCN[sceneIdx] = SCN[sceneIdx] || { bgs: new Set(), sigs: [], sprites: 0, noBG: 0 };
      if (f.bg) S.bgs.add(f.bg); else S.noBG++;
      const boxes = [];
      for (const r of f.sprites) {
        if (!r.ok) { E(f.t, 'SPRITE BELUM SIAP', r.n); continue; }
        if (r.n === 'Siluet Seseorang') E(f.t, 'SPRITE TERLARANG', '"Siluet Seseorang" tidak boleh dipakai (tokoh wajib berpakaian)');
        if (r.n === 'Sosok di Balik Layar') Wn(f.t, 'SPRITE ANONIM', '"Sosok di Balik Layar" hanya untuk pihak yang memang anonim di naskah — pastikan');
        if (r.skip || (r.al !== undefined && r.al < .5)) continue;
        S.sprites++;
        boxes.push(r);
        if (r.k === 'char' && r.h < 110) Wn(f.t, 'TOKOH TERLALU KECIL', `${r.n} tinggi tampil ${Math.round(r.h)} px (<110)`);
        if (r.k === 'char' && r.h > CH_ * .8) Wn(f.t, 'TOKOH TERLALU BESAR', `${r.n} memakai ${Math.round(r.h / CH_ * 100)}% tinggi kanvas`);
      }
      f.tags.forEach(tg => boxes.push({ n: 'TAG', k: 'tag', x: tg.x, y: tg.y, w: tg.w, h: tg.h + 10 }));   // +10 = ujung penunjuk tag
      const G2 = boxes.map(b => sx(it, b)), names = boxes.map(b => b.n);
      /* terpotong tepi kanvas (kotak terlihat) */
      boxes.forEach((b, i) => {
        if (b.k === 'bg') return;                       // kendaraan/gedung boleh masuk-keluar
        const cut = Math.max(0, -b.x) + Math.max(0, b.x + b.w - CW_) + Math.max(0, -b.y) + Math.max(0, b.y + b.h - CH_);
        if (cut > 4) E(f.t, 'ILUSTRASI TERPOTONG', `${names[i]} keluar kanvas ±${Math.round(cut)} px`);
      });
      /* tumpang tindih antar-elemen */
      for (let i = 0; i < G2.length; i++) for (let j = i + 1; j < G2.length; j++) {
        const a = G2[i], b = G2[j], ov = ix(a, b, 3); if (!ov) continue; const mn = Math.min(a.w * a.h, b.w * b.h) || 1, fr = ov / mn;
        if (a.k === 'tag' && b.k === 'tag') E(f.t, 'TAG BERTUMPUK', `${names[i]}/${names[j]} saling menutupi`);
        else if (a.k === 'tag' || b.k === 'tag') {
          const o2 = a.k === 'tag' ? b : a, nm = a.k === 'tag' ? names[j] : names[i];
          if (o2.k === 'bg') continue;
          if (fr > .04 || ov > 140) E(f.t, o2.k === 'char' ? 'TAG MENUTUPI TOKOH' : 'TAG MENUTUPI OBJEK', `tag menimpa ${nm} (${Math.round(fr * 100)}%)`);
        }
        else if (a.k === 'char' && b.k === 'char' && fr > .35) E(f.t, 'TOKOH BERTUMPUK', `${names[i]} x ${names[j]} ${Math.round(fr * 100)}% (>35%)`);
        else if (a.k === 'obj' && b.k === 'obj' && fr > .25) E(f.t, 'OBJEK BERTUMPUK', `${names[i]} x ${names[j]} ${Math.round(fr * 100)}% (>25%)`);
        else if (((a.k === 'obj' && b.k === 'char') || (a.k === 'char' && b.k === 'obj')) && fr > .6) Wn(f.t, 'OBJEK TERTUTUP TOKOH', `${names[i]} x ${names[j]} ${Math.round(fr * 100)}%`);
      }
      /* teks DOM menutupi ilustrasi */
      texts.forEach(x => G2.forEach((b, i) => { if (b.k !== 'bg' && ix(x.r, b, 3)) E(f.t, 'TEKS MENUTUPI ILUSTRASI', `"${x.txt}" menimpa ${names[i]}`); }));

      /* piksel: latar penuh, bukan warna chrome, motion */
      const p = pix(f.canvas);
      if (p.hole > .01) E(f.t, 'LATAR TIDAK PENUH', `${(p.hole * 100).toFixed(1)}% piksel kanvas transparan — BG.* harus menutup seluruh kanvas`);
      if (CHROME.some(c => dist(p.top, c) < 45)) E(f.t, 'LATAR NAVY', 'bagian atas latar adegan berwarna navy/chrome (latar adegan harus berwarna terang/hangat)');
      if (CHROME.some(c => dist(p.floor, c) < 45)) E(f.t, 'LANTAI NAVY', 'bagian bawah latar adegan berwarna navy/chrome');
      S.sigs.push({ t: f.t, sig: p.sig, top: p.top });
    }
  }

  /* ---------- 5. pemeriksaan per adegan ---------- */
  let prev = null;
  for (let i = 0; i < NSC - 1; i++) {
    const S = SCN[i]; if (!S) { E(SCS[i], 'ADEGAN', `adegan ${i + 1} tidak punya kanvas yang bisa diperiksa`); continue; }
    const tag = `adegan ${i + 1}`;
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

  /* ---------- 7. logo ---------- */
  try {
    const tl = LOGO_T + 2.6; renderFrame(tl);
    const lg = document.getElementById('logo');
    if (!lg) E(tl, 'LOGO', 'elemen #logo tidak ada');
    else {
      const im = new Image(); const blob = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(LOGO_SVG);
      await new Promise(r => { im.onload = r; im.onerror = r; im.src = blob; });
      const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 1024, 1024);
      const d = x.getImageData(0, 0, 1024, 1024).data; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
      for (let y = 0; y < 1024; y++) for (let xx = 0; xx < 1024; xx++) { const i = (y * 1024 + xx) * 4; if (Math.abs(d[i] - 5) + Math.abs(d[i + 1] - 30) + Math.abs(d[i + 2] - 52) > 40) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      const lr = lg.getBoundingClientRect(), sr = stage.getBoundingClientRect(), k = sr.width / W;
      const scl = lr.width / k / 1024, ox = (lr.left + lr.width / 2 - sr.left) / k, cxArt = ox + ((x0 + x1 + 1) / 2 - 512) * scl;
      meta.logo = { artCenterX: +cxArt.toFixed(2), artBox: [x0, y0, x1, y1], scale: scl };
      if (Math.abs(cxArt - 540) > 2.5) E(tl, 'LOGO TIDAK DI TENGAH', `pusat artwork x=${cxArt.toFixed(1)} px (harus 540 ±2,5). Geser kontainer logo sebesar ${(540 - cxArt).toFixed(1)} px`);
      const ax0 = ox + (x0 - 512) * scl, ax1 = ox + (x1 + 1 - 512) * scl;
      if (ax0 < 0 || ax1 > 1080) E(tl, 'LOGO TERPOTONG', `artwork x ${ax0.toFixed(0)}–${ax1.toFixed(0)} keluar frame`);
    }
  } catch (e) { E(0, 'LOGO', String(e.message || e)); }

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

  const sc = await p.evaluate(() => ({ S: SCS, N: NSC, L: LOGO_T, D: DUR }));
  const shots = [];
  for (let i = 0; i < sc.N; i++) { const a = sc.S[i], e = i < sc.N - 1 ? sc.S[i + 1] : sc.D; shots.push(a + .7, (a + e) / 2, e - .7); if (i > 0 && i < sc.N - 1) shots.push(a); }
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
  console.log(`QC vektor: ${res.meta.samples} sampel, ${res.meta.sceneCanvases} kanvas adegan` + (res.meta.logo ? `, logo pusat x=${res.meta.logo.artCenterX}` : ''));
  if (warns.length) { console.log(`PERINGATAN (${warns.length}) — periksa visual:`); warns.forEach(i => console.log(fmt(i))); }
  fs.writeFileSync(`${out}/qc_report.json`, JSON.stringify({ file, meta: res.meta, errors: errs, warnings: warns }, null, 1));
  if (!errs.length && !(opt.strict && warns.length)) { console.log('QC LULUS: 0 masalah' + (warns.length ? ` (${warns.length} peringatan)` : '')); process.exit(0); }
  console.log(`QC GAGAL: ${errs.length} masalah` + (opt.strict ? ` + ${warns.length} peringatan (--strict)` : '')); errs.forEach(i => console.log(fmt(i)));
  process.exit(1);
})();
