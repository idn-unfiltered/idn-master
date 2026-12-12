"""IDN sfx.py v5 (loop): SFX sintetis + mix di bawah voice-over. Tidak perlu diedit per episode.
Pakai: python3 sfx.py in.wav AL.json episode.json [mix.wav]
episode.json: {"scs":[0,14.2,29.0],"sfx":[["ping",["w",2,"kata",-0.15],0.5],["tick",["s",4,0.1]],["thump",12.3]]}
Waktu: angka detik, ["w",kalimat,"kata",geser] atau ["s",kalimat,geser]. Whoosh otomatis di tiap batas adegan; tanpa sting/logo (video berputar mulus).
Suara asli tidak diubah volume/kecepatannya (hanya resample 48 kHz); bila hampir clip, SFX saja yang dibatasi."""
import json,re,sys,wave,math,numpy as np
from scipy.signal import butter,lfilter,resample_poly
SR=48000;TAIL=0.0;LEVEL=.22   # TAIL=0: durasi video = durasi voice-over, agar loop tanpa jeda
WAV=sys.argv[1] if len(sys.argv)>1 else 'in.wav'
ALF=sys.argv[2] if len(sys.argv)>2 else 'AL.json'
EPF=sys.argv[3] if len(sys.argv)>3 else 'episode.json'
OUTF=sys.argv[4] if len(sys.argv)>4 else 'mix.wav'
EP=json.load(open(EPF,encoding='utf8'))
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

# ---- jadwal dari episode.json ----
FX=dict(whoosh=(whoosh,.55),ping=(ping,.5),tick=(tick,.6),glitch=(glitch,.6),rise=(rise,.35),crack=(crack,.55),thump=(thump,.8),sting=(sting,.45))
def when(v):
    if isinstance(v,(int,float)):return v
    if v[0]=='w':return Wd(v[1],v[2])+(v[3] if len(v)>3 else 0)
    return sa(v[1])+(v[2] if len(v)>2 else 0)
for x in EP['scs'][1:]:put(x-.31,whoosh(),.55)
for e in EP.get('sfx',[]):
    fn,g=FX[e[0]];put(when(e[1]),fn(),e[2] if len(e)>2 else g)

if np.abs(out).max()==0:raise SystemExit('tidak ada SFX terjadwal')
pk=np.abs(voice).max();sf=out/np.abs(out).max()*pk*LEVEL
v=np.zeros((nch,N));v[:,:voice.shape[1]]=voice
add=np.clip(sf[None,:],np.minimum(-.98-v,0),np.maximum(.98-v,0))
mix=v+add
print('durasi voice',round(DURV,3),'mix',round(N/SR,3),'| voice peak',round(pk,3),'mix peak',round(np.abs(mix).max(),3))
m16=(np.clip(mix,-1,1)*32767).astype(np.int16).T.copy()
o=wave.open(OUTF,'wb');o.setnchannels(nch);o.setsampwidth(2);o.setframerate(SR);o.writeframes(m16.tobytes());o.close()
