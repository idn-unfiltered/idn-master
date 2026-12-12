"""Rakit episode. Pakai: python3 build.py FOLDER_EPISODE
Gaya: pixel art RPG 32-bit 3/4 atas (template v5 LOOP: tanpa logo/signature, frame akhir menyambung ke frame awal).
Isi folder: in.wav (PCM 16-bit), AL.json, scenes.js, episode.json.
episode.json: {"title":"Judul","scs":[0,14.2,29.0],"sfx":[...]}  (scs = awal tiap adegan; adegan terakhir berakhir di DUR)
scenes.js: semua adegan (SC/CHIP/LB2); boleh memakai SCS, DUR, LOOP_X. Adegan terakhir: SC(SCS[n-1],DUR+1,...). Koordinat kanvas 252x260 (SCU=3).
Hasil: mix.wav, index_reel.html"""
import sys,re,json,base64,subprocess,wave,os
from pathlib import Path
M=Path(__file__).resolve().parent;E=Path(sys.argv[1]).resolve()
ep=json.load(open(E/'episode.json',encoding='utf8'))
al=json.load(open(E/'AL.json',encoding='utf8'))
run=lambda *a:subprocess.run([str(q) for q in a],check=True)
run(sys.executable,M/'sfx.py',E/'in.wav',E/'AL.json',E/'episode.json',E/'mix.wav')
run('ffmpeg','-y','-v','error','-i',E/'mix.wav','-c:a','aac','-b:a','128k',E/'mix.m4a')
with wave.open(str(E/'mix.wav')) as w:dur=round(w.getnframes()/w.getframerate(),3)
html=(M/'IDN_TEMPLATE_index_reel_v4_pixel.html').read_text(encoding='utf8')
def sub(pat,new):
    global html
    html,n=re.subn(pat,lambda m:new,html,count=1,flags=re.M)
    if n!=1:sys.exit('pola template tidak ditemukan: '+pat)
js=lambda o:json.dumps(o,ensure_ascii=False).replace('</','<\\/')
scs=ep['scs']
sub(r'^const AL=.*$','const AL='+js(al)+';')
sub(r'^const DUR=[^;]*;',f'const DUR={dur};')
sub(r'^const SCS=[^;]*;','const SCS=['+','.join(map(str,scs))+'];')
sub(r'^const NSC=[^;]*;',f'const NSC={len(scs)};')
a=html.rfind('/*',0,html.index('ADEGAN CONTOH'));b=html.index('/* ===== LOOP SEAMLESS')
html=html[:a]+'SCU=3;\nwindow.VREADY=Promise.resolve(); // dipakai render.py\n'+(E/'scenes.js').read_text(encoding='utf8')+'\n\n'+html[b:]
a=html.index('/* ---------- QC otomatis');b=html.index('/* ---------- player')
html=html[:a]+html[b:]
au=base64.b64encode((E/'mix.m4a').read_bytes()).decode()
sub(r'<audio id="au" preload="auto" src="">',f'<audio id="au" preload="auto" src="data:audio/mp4;base64,{au}">')
out=E/'index_reel.html';out.write_text(html,encoding='utf8')
if (E/'newsprites.py').exists():sys.exit('newsprites.py belum didukung untuk gaya pixel')
print('OK',out,'DUR',dur)
