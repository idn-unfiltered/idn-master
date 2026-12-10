#!/usr/bin/env python3
"""IDN sheet_generator.py — v3 (gaya CHIBI VECTOR, SVG).

Menggantikan sheet_generator.py lama (pixel art, PIL, palet 31 warna). Alat ini TIDAK dipakai di alur episode
rutin; hanya untuk (a) membuat lembar contoh (character sheet) library, (b) mengekspor sprite, dan
(c) membuat sprite BARU bergaya sama bila scene butuh peran/benda yang belum ada, lalu menyisipkannya
ke SALINAN HTML episode (bukan file master).

Butuh: python3 + playwright (chromium). Tidak butuh PIL.

PERINTAH
  python3 sheet_generator.py sheet  <library_atau_template.html> out.png [--cols=6] [--scale=1.0]
      Lembar contoh seluruh sprite (dikelompokkan per kategori) -> PNG.
  python3 sheet_generator.py export <library_atau_template.html> out_dir [--png]
      Ekspor tiap sprite jadi .svg (dan .png 4x bila --png).
  python3 sheet_generator.py init   newsprites.py
      Membuat berkas contoh definisi sprite baru (edit, lalu jalankan 'new').
  python3 sheet_generator.py new    newsprites.py out_dir [--merge=episode.html --out=episode_baru.html]
      Validasi + pratinjau sprite baru -> out_dir/new_sprites_preview.png, out_dir/new_sprites.js, dan *.svg.
      Dengan --merge: menyisipkan sprite ke SALINAN HTML (episode atau library) di --out. Berkas asli tidak diubah.

ATURAN GAYA (diperiksa oleh 'new')
  * Semua digambar dari kode sebagai SVG vektor; DILARANG <image>, font eksternal, referensi luar, gradien rumit.
  * Outline seragam: warna #3a2a22, tebal 3 (helper R/Ci/El/Pa/Ln di bawah sudah memakainya).
  * Orang = 120x160, berpakaian (gunakan person()); kaki menapak dekat y=154; kepala dekat tengah (x=60).
    Dilarang tubuh polos/siluet satu warna kecuali peran anonim di naskah.
  * Kendaraan/properti: bayangan lonjong di dasar (SH), dasar objek sekitar 6-10 unit di atas tepi bawah viewBox.
  * Tidak boleh terpotong di tepi viewBox (diukur dari piksel terlihat).
  * Kategori + nama menentukan jenis di template: kategori berawalan Warga/Elit/Keamanan/Lainnya = 'char';
    kategori 'Kendaraan' atau nama memuat Gedung/Kantor/Rumah/Tambang/Pagar = 'bg'; selain itu 'obj'.
  * Nama baru harus unik; tulis dalam Bahasa Indonesia, huruf awal kapital.
Laporkan nama + ukuran sprite baru di akhir episode agar ditambahkan ke library master.
"""
import sys, os, re, json, html, importlib.util, xml.dom.minidom
from pathlib import Path

# ============================ PRIMITIF VEKTOR (setara library JS) ============================
OL, SW = '#3a2a22', 3
ST = f'stroke="{OL}" stroke-width="{SW}" stroke-linejoin="round" stroke-linecap="round"'
def R(x, y, w, h, r, f, e=''):  return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{f}" {ST} {e}/>'
def RS(x, y, w, h, r, f, sc, sw=2): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{f}" stroke="{sc}" stroke-width="{sw}" stroke-linejoin="round"/>'
def Rn(x, y, w, h, r, f, e=''): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{f}" {e}/>'
def Ci(x, y, r, f, e=''):       return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}" {ST} {e}/>'
def Cn(x, y, r, f, e=''):       return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{f}" {e}/>'
def El(x, y, rx, ry, f, e=''):  return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{f}" {ST} {e}/>'
def En(x, y, rx, ry, f, e=''):  return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{f}" {e}/>'
def Pa(d, f, e=''):             return f'<path d="{d}" fill="{f}" {ST} {e}/>'
def Pn(d, f, e=''):             return f'<path d="{d}" fill="{f}" {e}/>'
def Ln(d, c=OL, w=3, e=''):     return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {e}/>'
def G(t, s):                    return f'<g transform="{t}">{s}</g>'
def TX(x, y, s, sz, f, e=''):   return f'<text x="{x}" y="{y}" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="{sz}" text-anchor="middle" fill="{f}" {e}>{s}</text>'
def SH(cx, cy, rx, ry=5):       return En(cx, cy, rx, ry, '#000', 'opacity=".14"')
def wheel(x, y, r):             return Ci(x, y, r, '#2b2d36') + Ci(x, y, r*.52, '#cfd6e0') + Cn(x, y, r*.16, '#6b7585')
def arch(x, y, r):              return Cn(x, y, r+4, '#1e1e26')

SK = ['#f7cfa6', '#e2a972', '#b87a47']          # warna kulit library
HAIR = {
 'short': 'M27 55 Q22 17 60 17 Q98 17 93 55 Q90 38 78 33 Q62 42 44 33 Q31 38 27 55Z',
 'part':  'M26 57 Q19 15 62 16 Q101 17 94 57 Q92 40 84 34 Q66 40 40 30 Q32 40 26 57Z',
 'long':  'M27 55 Q23 18 60 18 Q97 18 93 55 Q86 36 72 34 Q52 42 40 34 Q31 40 27 55Z',
 'bun':   'M27 55 Q22 18 60 18 Q98 18 93 55 Q88 36 74 34 Q60 40 46 34 Q32 38 27 55Z'}

def person(**o):
    """Generator tokoh chibi 120x160 (port dari library). Opsi: skin hair top pants shoe sleeve style(short|part|long|bun)
    skirt skirtDeco shorts back holdBack torso mid arms hold glove hijab hat front open noFace eyeY"""
    g = o.get
    sk, ha, top = g('skin') or SK[0], g('hair') or '#2b1d18', g('top') or '#4a7fc1'
    pants, shoe = g('pants') or '#3d4c6e', g('shoe') or '#3a2a22'
    slv = g('sleeve') or top
    s = SH(60, 153, 32) + (g('back') or '')
    st = g('style')
    if st == 'long': s += Pa('M24 54 Q20 18 60 16 Q100 18 96 54 L99 100 Q60 110 21 100Z', ha)
    if st == 'bun':  s += Ci(60, 13, 11, ha)
    if g('skirt'):
        s += Pa('M42 120 L78 120 L87 148 L33 148Z', g('skirt')) + (g('skirtDeco') or '') + R(42, 144, 16, 9, 4.5, shoe) + R(62, 144, 16, 9, 4.5, shoe)
    else:
        lc = sk if g('shorts') else pants
        s += R(44, 122, 14, 26, 5, lc) + R(62, 122, 14, 26, 5, lc)
        if g('shorts'): s += R(43, 120, 16, 15, 4, pants) + R(61, 120, 16, 15, 4, pants)
        s += R(41, 145, 19, 9, 4.5, shoe) + R(60, 145, 19, 9, 4.5, shoe)
    s += (g('holdBack') or '')
    s += Pa('M41 94 Q41 89 47 89 L73 89 Q79 89 79 94 L81 124 Q81 129 76 129 L44 129 Q39 129 39 124Z', top)
    s += Pn('M70 89 L73 89 Q79 89 79 94 L81 124 Q81 129 76 129 L70 129Z', 'rgba(0,0,0,.13)')
    s += (g('torso') or '') + (g('mid') or '')
    s += g('arms') or (R(29, 92, 13, 31, 6, slv) + Ci(35.5, 125, 6, g('glove') or sk) + R(78, 92, 13, 31, 6, slv) + Ci(84.5, 125, 6, g('glove') or sk))
    s += (g('hold') or '')
    s += R(53, 82, 14, 13, 4, sk)
    hj = bool(g('hijab'))
    if not hj: s += Ci(27, 58, 6.5, sk) + Ci(93, 58, 6.5, sk)
    s += El(60, 55, 29 if hj else 34, 28 if hj else 31, sk)
    ey = g('eyeY') or 60
    if not g('noFace'):
        s += En(47, ey, 4.4, 5.8, OL) + En(73, ey, 4.4, 5.8, OL) + En(48.6, ey-2.4, 1.7, 1.9, '#fff') + En(74.6, ey-2.4, 1.7, 1.9, '#fff')
        s += En(39, 68, 5, 3, '#ef8f7a', 'opacity=".45"') + En(81, 68, 5, 3, '#ef8f7a', 'opacity=".45"')
        s += Ln('M41 51 Q47 48 53 51', ha, 2.6) + Ln('M67 51 Q73 48 79 51', ha, 2.6)
        s += Pn('M53 69 Q60 82 67 69Z', '#9a2f2f', f'stroke="{OL}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"') if g('open') else Ln('M55 71 Q60 75.5 65 71', '#7a3b2e', 2.4)
    if st in HAIR: s += Pa(HAIR[st], ha)
    s += (g('hat') or '') + (g('front') or '')
    return s

def suit(jacket, tie, shirt='#fff'):
    return dict(top=jacket,
        torso=Pa('M52 89 L60 110 L68 89Z', shirt) + Pa('M57.5 93 L62.5 93 L64 112 L60 117 L56 112Z', tie)
              + Ln('M52 89 L46 112 L58 126', '#0003', 2) + Ln('M68 89 L74 112 L62 126', '#0003', 2))

# ============================ DEFINISI SPRITE BARU ============================
class Sprite:
    def __init__(self, cat, name, w, h, inner):
        self.c, self.n, self.w, self.h, self.inner = cat, name, int(w), int(h), inner
    def svg(self, scale=1):
        return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {self.w} {self.h}" '
                f'width="{round(self.w*scale)}" height="{round(self.h*scale)}">{self.inner}</svg>')
    def kind(self):
        if re.search(r'Warga|Elit|Keamanan|Lainnya', self.c): return 'char'
        if self.c == 'Kendaraan' or re.search(r'Gedung|Kantor|Rumah|Tambang|Pagar', self.n): return 'bg'
        return 'obj'

def new_sprite(cat, name, w, h, inner): return Sprite(cat, name, w, h, inner)

EXAMPLE = '''"""Definisi sprite baru IDN (gaya chibi vector). Jalankan:
   python3 sheet_generator.py new newsprites.py hasil/ --merge=index_reel.html --out=index_reel.html.baru
Semua primitif (R, Ci, El, Pa, Ln, G, SH, person, suit, ...) otomatis tersedia."""
from sheet_generator import *

NEW = []

# Contoh 1: tokoh baru (berpakaian) — Dokter: jas putih, stetoskop
NEW.append(new_sprite('Lainnya', 'Dokter', 120, 160, person(
    style='part', hair='#25201c', top='#f6f8fb', pants='#4b6fa0', shoe='#1c1c20',
    torso=Pa('M52 89 L60 104 L68 89Z', '#86bbff') + Ln('M50 92 Q48 112 60 114 Q72 112 70 92', '#6b7585', 2.5) + Ci(60, 116, 3.5, '#cfd6e0'))))

# Contoh 2: objek baru — Peti Bukti (kategori 'Properti & Lingkungan' => objek 'obj')
NEW.append(new_sprite('Properti & Lingkungan', 'Peti Bukti', 120, 100,
    SH(60, 92, 40) + R(14, 38, 92, 50, 6, '#c9a46a') + Rn(18, 42, 84, 8, 2, 'rgba(255,255,255,.35)')
    + R(10, 28, 100, 16, 6, '#a97a45') + R(50, 52, 20, 14, 3, '#e9c46a') + Ln('M14 70 L106 70', '#8a5a2b', 2.5)))
'''

# ============================ MUAT SPRITE DARI HTML ============================
LOAD_JS = """()=>{const S=window.IDN_SPRITES||(typeof VEC!=='undefined'?VEC.S:null);
 if(!S)throw new Error('library sprite tidak ditemukan (butuh IDN_SPRITES atau VEC)');
 const f=window.spriteSVG||((sp,k)=>VEC.spriteSVG(sp,k));
 return S.map(sp=>({c:sp.c,n:sp.n,w:sp.w,h:sp.h,svg:f(sp,1)}))}"""

def _pw():
    try:
        from playwright.sync_api import sync_playwright
        return sync_playwright
    except Exception:
        sys.exit('playwright belum terpasang: pip install playwright --break-system-packages && playwright install chromium')

def load_sprites(htmlfile):
    with _pw()() as p:
        b = p.chromium.launch(); pg = b.new_page()
        pg.goto('file://' + os.path.abspath(htmlfile)); pg.wait_for_timeout(300)
        data = pg.evaluate(LOAD_JS); b.close()
    return data

def cat_class(c, n):
    if re.search(r'Warga|Elit|Keamanan|Lainnya', c): return 'char'
    if c == 'Kendaraan' or re.search(r'Gedung|Kantor|Rumah|Tambang|Pagar', n): return 'bg'
    return 'obj'

# ============================ LEMBAR CONTOH ============================
CSS = """body{margin:0;padding:28px 32px 40px;background:#fbf6e8;color:#3a2a22;font:600 14px/1.3 'Segoe UI',Arial,sans-serif;
background-image:linear-gradient(#eadfc4 1px,transparent 1px),linear-gradient(90deg,#eadfc4 1px,transparent 1px);background-size:40px 40px}
h1{margin:0;font-size:26px;letter-spacing:.5px}.sub{color:#7a6a58;margin:4px 0 8px;font-weight:500}
h2{display:inline-block;margin:22px 0 4px;padding:7px 18px;background:#e8d9b4;border-radius:12px;font-size:17px;letter-spacing:.5px}
.sec{border-top:2px solid #e4d6b2;margin-top:-17px;padding-top:26px}
.g{display:grid;gap:10px 14px;align-items:end}.t{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;text-align:center}
.t svg{display:block;overflow:visible}.t span{margin-top:6px;font-size:13px;max-width:170px}.t small{color:#9a8a76;font-weight:500}"""

def sheet_html(sprites, title, sub, cols, scale):
    out = [f'<!DOCTYPE html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body><h1>{html.escape(title)}</h1><div class="sub">{html.escape(sub)}</div>']
    cats = []
    for s in sprites:
        if s['c'] not in cats: cats.append(s['c'])
    for c in cats:
        out.append(f'<div class="sec"><h2>{html.escape(c.upper())}</h2><div class="g" style="grid-template-columns:repeat({cols},1fr)">')
        for s in [x for x in sprites if x['c'] == c]:
            svg = s['svg']
            svg = re.sub(r'width="\d+" height="\d+"', f'width="{round(s["w"]*scale)}" height="{round(s["h"]*scale)}"', svg, count=1)
            out.append(f'<div class="t">{svg}<span>{html.escape(s["n"])}</span><small>{s["w"]}×{s["h"]} · {cat_class(s["c"], s["n"])}</small></div>')
        out.append('</div></div>')
    out.append('</body></html>')
    return ''.join(out)

def screenshot_html(doc, png, width=1500):
    with _pw()() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width': width, 'height': 900})
        pg.set_content(doc); pg.wait_for_timeout(200)
        pg.screenshot(path=png, full_page=True); b.close()

def cmd_sheet(src, png, opt):
    sp = load_sprites(src); cols = int(opt.get('cols', 6)); scale = float(opt.get('scale', 1.0))
    doc = sheet_html(sp, 'INDONESIA UNFILTERED — CHARACTER SHEET (CHIBI VECTOR)',
                     f'{len(sp)} sprite · SVG vektor · outline {OL} 3px · tokoh wajib berpakaian', cols, scale)
    screenshot_html(doc, png, width=int(260*cols*scale)+80)
    print(f'OK {png} ({len(sp)} sprite)')

def cmd_export(src, outdir, opt):
    sp = load_sprites(src); os.makedirs(outdir, exist_ok=True)
    with _pw()() as p:
        b = p.chromium.launch(); pg = b.new_page()
        for s in sp:
            fn = re.sub(r'[^A-Za-z0-9]+', '_', s['n']).strip('_')
            Path(outdir, fn + '.svg').write_text(s['svg'], encoding='utf8')
            if opt.get('png'):
                pg.set_content(f'<body style="margin:0;background:transparent">{re.sub(r"width=.\d+. height=.\d+.", f"width=\"{s["w"]*4}\" height=\"{s["h"]*4}\"", s["svg"], count=1)}</body>')
                pg.locator('svg').screenshot(path=str(Path(outdir, fn + '.png')), omit_background=True)
        b.close()
    print(f'OK {len(sp)} sprite -> {outdir}')

# ============================ SPRITE BARU: validasi, pratinjau, merge ============================
CHECK_JS = """async(a)=>{const out=[];for(const s of a){const k=4,im=new Image();
 await new Promise(r=>{im.onload=r;im.onerror=r;im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(s.svg)});
 if(!im.width){out.push({n:s.n,err:'SVG tidak bisa dirender'});continue}
 const c=document.createElement('canvas');c.width=s.w*k;c.height=s.h*k;const g=c.getContext('2d');g.drawImage(im,0,0,c.width,c.height);
 const d=g.getImageData(0,0,c.width,c.height).data;let x0=1e9,y0=1e9,x1=-1,y1=-1,n=0;
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){if(d[(y*c.width+x)*4+3]>16){n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
 out.push({n:s.n,empty:n===0,bbox:[x0/k,y0/k,(x1+1)/k,(y1+1)/k]})}return out}"""

def validate(sprites, existing_names, page):
    errs, warns = [], []
    names = set()
    for s in sprites:
        E = lambda m: errs.append(f'{s.n}: {m}'); W = lambda m: warns.append(f'{s.n}: {m}')
        if not re.match(r'^[A-Z0-9]', s.n): W('nama sebaiknya diawali huruf kapital')
        if s.n in existing_names: E('nama sudah ada di library/HTML tujuan')
        if s.n in names: E('nama ganda di berkas definisi')
        names.add(s.n)
        if s.n == 'Siluet Seseorang' or s.n == 'Siluet warga (kerumunan)': E('nama terlarang')
        if re.search(r'<image|xlink:href|href=|url\(|@import|<script|<foreignObject', s.inner): E('berisi elemen/referensi terlarang (image/href/url/script/foreignObject)')
        try: xml.dom.minidom.parseString(s.svg())
        except Exception as e: E(f'SVG tidak valid: {e}'); continue
        if OL not in s.inner: W(f'tidak memakai outline {OL} (pakai helper R/Ci/El/Pa/Ln)')
        if s.kind() == 'char' and (s.w, s.h) != (120, 160): E(f'tokoh harus 120x160 (sekarang {s.w}x{s.h})')
        if '`' in s.inner or '${' in s.inner: E('mengandung ` atau ${ (merusak template literal JS)')
    if errs: return errs, warns
    res = page.evaluate(CHECK_JS, [{'n': s.n, 'svg': s.svg(), 'w': s.w, 'h': s.h} for s in sprites])
    for s, r in zip(sprites, res):
        E = lambda m: errs.append(f'{s.n}: {m}'); W = lambda m: warns.append(f'{s.n}: {m}')
        if r.get('err'): E(r['err']); continue
        if r['empty']: E('gambar kosong'); continue
        x0, y0, x1, y1 = r['bbox']
        if x0 < .5 or y0 < .5 or x1 > s.w - .5 or y1 > s.h - .5: E(f'terpotong di tepi viewBox (bbox {x0:.0f},{y0:.0f}–{x1:.0f},{y1:.0f} dari {s.w}x{s.h})')
        if s.kind() == 'char':
            if y1 < s.h - 12: W(f'kaki tidak dekat dasar (dasar visual y={y1:.0f}, idealnya ≥ {s.h-10})')
            cx = (x0 + x1) / 2
            if abs(cx - 60) > 24: W(f'tubuh tidak terpusat (tengah x={cx:.0f})')
    return errs, warns

def to_js(sprites):
    lines = ['/* ---- sprite BARU (sheet_generator.py v3) ---- */']
    for s in sprites:
        lines.append(f"add({json.dumps(s.c, ensure_ascii=False)},{json.dumps(s.n, ensure_ascii=False)},{s.w},{s.h},()=>`{s.inner}`);")
    return '\n'.join(lines) + '\n'

def cmd_new(defs, outdir, opt):
    spec = importlib.util.spec_from_file_location('newsprites', defs); m = importlib.util.module_from_spec(spec)
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); spec.loader.exec_module(m)
    sprites = list(getattr(m, 'NEW', []))
    if not sprites: sys.exit('NEW kosong di ' + defs)
    os.makedirs(outdir, exist_ok=True)
    merge = opt.get('merge'); existing = set()
    if merge: existing = {s['n'] for s in load_sprites(merge)}
    with _pw()() as p:
        b = p.chromium.launch(); pg = b.new_page()
        errs, warns = validate(sprites, existing, pg); b.close()
    for w in warns: print('WARN ', w)
    for e in errs: print('ERROR', e)
    for s in sprites: Path(outdir, re.sub(r'[^A-Za-z0-9]+', '_', s.n).strip('_') + '.svg').write_text(s.svg(), encoding='utf8')
    data = [dict(c=s.c, n=s.n, w=s.w, h=s.h, svg=s.svg()) for s in sprites]
    screenshot_html(sheet_html(data, 'SPRITE BARU — PRATINJAU', 'bandingkan ukuran/gaya dengan library sebelum dipakai', min(6, len(data)) or 1, 1.3), str(Path(outdir, 'new_sprites_preview.png')), 1200)
    Path(outdir, 'new_sprites.js').write_text(to_js(sprites), encoding='utf8')
    if errs: sys.exit(f'GAGAL: {len(errs)} error. Perbaiki lalu ulangi.')
    if merge:
        out = opt.get('out') or (merge + '.baru')
        if os.path.abspath(out) == os.path.abspath(merge): sys.exit('--out tidak boleh sama dengan berkas asli (master tidak boleh ditimpa)')
        src = Path(merge).read_text(encoding='utf8'); mark = '/* ================= RENDER & API ================= */'
        if src.count(mark) != 1: sys.exit('penanda RENDER & API tidak ditemukan tepat satu kali di ' + merge)
        Path(out).write_text(src.replace(mark, to_js(sprites) + '\n' + mark), encoding='utf8')
        print('MERGE ->', out)
    print(f'OK {len(sprites)} sprite baru: ' + ', '.join(f'{s.n} ({s.w}x{s.h}, {s.kind()})' for s in sprites))
    print('Laporkan sprite ini di akhir episode agar ditambahkan ke library master.')

def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]
    opt = {}
    for x in sys.argv[1:]:
        if x.startswith('--'):
            k, _, v = x[2:].partition('='); opt[k] = v or True
    if not a: print(__doc__); return
    c = a[0]
    if c == 'sheet' and len(a) >= 3: cmd_sheet(a[1], a[2], opt)
    elif c == 'export' and len(a) >= 3: cmd_export(a[1], a[2], opt)
    elif c == 'init' and len(a) >= 2:
        if os.path.exists(a[1]): sys.exit('berkas sudah ada: ' + a[1])
        Path(a[1]).write_text(EXAMPLE, encoding='utf8'); print('dibuat', a[1])
    elif c == 'new' and len(a) >= 3: cmd_new(a[1], a[2], opt)
    else: print(__doc__)

if __name__ == '__main__': main()
