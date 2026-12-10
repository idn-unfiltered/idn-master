"""IDN Unfiltered — generator SFX sintetis + mix di bawah voice-over (v3, generik).
Pakai : python3 sfx.py in.wav AL.json [mix.wav]
Input : in.wav  = voice-over asli (PCM 16-bit; jika bukan, konversi dulu dengan ffmpeg tanpa mengubah suara)
        AL.json = [{"text","a","b","words":[{"w","a","b"}]}]  (sama dengan konstanta AL di template)
Output: mix.wav = WAV asli + SFX; sample rate output = 48 kHz, jumlah kanal = kanal WAV asli.
        Panjang mix = panjang WAV + TAIL detik (maks 1 dtk, untuk fade-out logo). Suara asli tidak diubah.
        Lalu encode: AAC untuk MP4, m4a base64 untuk HTML (audio HTML = mix yang sama dengan MP4).
Per episode, EDIT HANYA blok "EPISODE" di bawah: SS (awal tiap scene = SCS template), LOGO_T, dan daftar put(...)
sesuai elemen yang BENAR-BENAR ada di scene (jangan memaksakan SFX untuk elemen yang tidak ada).
Level SFX ~22% dari puncak suara; mix di-scale bila hampir clip. Timing SFX mengikuti timing kata perkiraan.
Butuh: numpy, scipy.
"""
import json,re,sys,wave,math,numpy as np
from scipy.signal import butter,lfilter,resample_poly
SR=48000;TAIL=1.0;LEVEL=.22
WAV=sys.argv[1] if len(sys.argv)>1 else 'in.wav'
ALF=sys.argv[2] if len(sys.argv)>2 else 'AL.json'
OUTF=sys.argv[3] if len(sys.argv)>3 else 'mix.wav'
AL=json.load(open(ALF,encoding='utf8'))
norm=lambda s:re.sub(r'[^a-z0-9]','',s.lower())
def Wd(i,w):
    for x in AL[i-1]['words']:
        if norm(x['w'])==norm(w):return x['a']
    raise KeyError(f'kata "{w}" tidak ada di kalimat {i}: '+' '.join(x['w'] for x in AL[i-1]['words']))
sa=lambda i:AL[i-1]['a']
# ---- baca voice-over (sample rate & kanal dari file, bukan asumsi) ----
w=wave.open(WAV);sr0=w.getframerate();nch=w.getnchannels();sw=w.getsampwidth()
if sw!=2:raise SystemExit('WAV bukan 16-bit; konversi dulu: ffmpeg -i in -c:a pcm_s16le in.wav')
raw=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(float)/32768;w.close()
raw=raw.reshape(-1,nch).T                       # (kanal, sampel)
g=math.gcd(SR,sr0);voice=np.array([resample_poly(c,SR//g,sr0//g) for c in raw]) if sr0!=SR else raw.copy()
DURV=voice.shape[1]/SR
N=int(round((DURV+TAIL)*SR));out=np.zeros(N)
rng=np.random.default_rng(7)
def put(t,x,g=1.0):
    i=int(t*SR);j=min(N,i+len(x))
    if i<0 or i>=N:return
    out[i:j]+=x[:j-i]*g
def tt(d):return np.arange(int(d*SR))/SR
def bp(x,lo,hi):
    b,a=butter(2,[lo/(SR/2),hi/(SR/2)],'band');return lfilter(b,a,x)
def whoosh(d=.62):
    t=tt(d);n=rng.standard_normal(len(t));y=np.zeros_like(n);seg=8
    for k in range(seg):
        a,b=int(len(t)*k/seg),int(len(t)*(k+1)/seg);fc=400+2600*np.sin(np.pi*(k+.5)/seg)
        y[a:b]=bp(n,fc*.7,fc*1.3)[a:b]
    env=np.sin(np.pi*t/d)**2;return y*env*.9
def ping(f=1320,d=.55):
    t=tt(d);return (np.sin(2*np.pi*f*t)+.4*np.sin(2*np.pi*f*2.01*t))*np.exp(-t*7)*.7
def tick(f=2200,d=.05):
    t=tt(d);return np.sin(2*np.pi*f*t)*np.exp(-t*90)*.8
def glitch(d=.4):
    t=tt(d);n=np.sign(rng.standard_normal(len(t)));step=int(SR*.03);y=n.copy()
    for k in range(0,len(t),step):
        if (k//step)%2:y[k:k+step]=0
    f=np.sin(2*np.pi*(300+900*rng.random())*t)*np.sign(np.sin(2*np.pi*23*t));return (bp(y,500,6000)*.6+f*.4)*np.exp(-t*5)
def rise(d=1.0):
    t=tt(d);f=110+110*t/d;ph=2*np.pi*np.cumsum(f)/SR;return (np.sin(ph)+.5*np.sin(2*ph))*(t/d)**1.5*.5*(1-np.exp(-(d-t)*30))
def crack(d=.12):
    t=tt(d);n=rng.standard_normal(len(t));return bp(n,1500,8000)*np.exp(-t*45)
def thump(d=.4):
    t=tt(d);f=70*np.exp(-t*6)+40;ph=2*np.pi*np.cumsum(f)/SR;return np.sin(ph)*np.exp(-t*9)*1.0
def sting(d=2.4):
    t=tt(d);y=sum(np.sin(2*np.pi*f*t) for f in (440,659.25,880))/3;return y*(1-np.exp(-t*8))*np.exp(-t*1.6)*.9

# ======================= EPISODE (edit per episode) =======================
SS=[6.415,14.58,20.2]          # awal scene ke-2 dst (= SCS[1:-1] di template); whoosh di tiap wipe
LOGO_T=66.53                   # = LOGO_T di template (awal kalimat signature)
for s in SS:put(s-.31,whoosh(),.55)                 # whoosh transisi
# contoh (hapus/ganti sesuai scene episode ini; waktu dari Wd(kalimat,'kata') / sa(kalimat)):
# put(Wd(3,'kata'),glitch(),.6)          # kata kunci tuduhan
# put(Wd(2,'kata')-.15,ping(),.5)        # pin lokasi muncul
# put(sa(4)+.1,tick(1800),.6)            # kartu / garis / pertanyaan muncul
# put(Wd(7,'kata'),rise(1.2),.35)        # elemen pengamanan menyala
# put(Wd(11,'kata'),crack(),.55)         # retak
# put(Wd(18,'kata'),thump(),.8)          # layar bergetar
put(LOGO_T,sting(),.45)                              # sting logo
# ===========================================================================

if np.abs(out).max()==0:raise SystemExit('tidak ada SFX terjadwal')
pk=np.abs(voice).max();sf=out/np.abs(out).max()*pk*LEVEL
mix=np.zeros((nch,N));mix[:,:voice.shape[1]]=voice;mix+=sf[None,:]
print('durasi voice',round(DURV,3),'mix',round(N/SR,3),'| voice peak',round(pk,3),'mix peak',round(np.abs(mix).max(),3))
if np.abs(mix).max()>.98:mix*=.98/np.abs(mix).max();print('di-scale agar tidak clip (suara asli ikut diturunkan seragam)')
m16=(np.clip(mix,-1,1)*32767).astype(np.int16).T.copy()
o=wave.open(OUTF,'wb');o.setnchannels(nch);o.setsampwidth(2);o.setframerate(SR);o.writeframes(m16.tobytes());o.close()
