"""Draf AL.json dari jeda audio. Pakai: python3 align.py in.wav naskah.txt [AL.json]
Timing adalah perkiraan; periksa daftar kalimat yang dicetak."""
import sys,re,json,subprocess,numpy as np
wav,txt=sys.argv[1],sys.argv[2];out=sys.argv[3] if len(sys.argv)>3 else 'AL.json'
SR=16000;HOP=.02
pcm=subprocess.run(['ffmpeg','-v','error','-i',wav,'-ac','1','-ar',str(SR),'-f','s16le','-'],check=True,capture_output=True).stdout
x=np.frombuffer(pcm,np.int16).astype(float)/32768;n=int(SR*HOP)
rms=np.sqrt((x[:len(x)//n*n].reshape(-1,n)**2).mean(1))
on=rms>max(.004,np.percentile(rms,95)*.06)
seg=[]
for i,v in enumerate(on):
    if not v:continue
    a,b=i*HOP,(i+1)*HOP
    if seg and a-seg[-1][1]<.18:seg[-1][1]=b
    else:seg.append([a,b])
if not seg:sys.exit('tidak ada suara terdeteksi')
t=open(txt,encoding='utf-8-sig').read()
t=re.sub(r'\[[^\]]*\]|<[^>]*>',' ',t)
sents=[s.strip() for s in re.split(r'(?<=[.!?…])\s+|\n+',t) if re.search(r'\w',s)]
N=len(sents)
if not N:sys.exit('naskah kosong')
cum=np.cumsum([b-a for a,b in seg]);total=cum[-1]
w=np.array([len(s) for s in sents],float);exp=np.cumsum(w)/w.sum()*total
P=len(seg)-1;K=N-1;cuts=[]
if K and P>=K:
    gap=np.array([seg[i+1][0]-seg[i][1] for i in range(P)])
    D=np.full((K,P),np.inf);B=np.zeros((K,P),int)
    for k in range(K):
        cost=(cum[:P]-exp[k])**2-4*gap
        if k==0:D[0]=cost;continue
        best,bi=np.inf,0
        for i in range(1,P):
            if D[k-1,i-1]<best:best,bi=D[k-1,i-1],i-1
            D[k,i]=best+cost[i];B[k,i]=bi
    i=int(np.argmin(D[K-1]))
    for k in range(K-1,-1,-1):cuts.append(i);i=B[k,i]
    cuts=cuts[::-1]
if len(cuts)==K:
    starts=[seg[0][0]]+[seg[i+1][0] for i in cuts];ends=[seg[i][1] for i in cuts]+[seg[-1][1]]
else:
    print('PERINGATAN: jeda kurang dari jumlah kalimat; dibagi proporsional')
    e=seg[0][0]+np.cumsum(w)/w.sum()*(seg[-1][1]-seg[0][0])
    starts=[seg[0][0]]+list(e[:-1]);ends=list(e)
AL=[]
for s,a,b in zip(sents,starts,ends):
    ws=s.split();c=np.cumsum([0]+[len(q)+1 for q in ws]);p=[round(float(a+(b-a)*v/c[-1]),3) for v in c]
    AL.append(dict(text=s,a=p[0],b=p[-1],words=[dict(w=q,a=p[i],b=p[i+1]) for i,q in enumerate(ws)]))
json.dump(AL,open(out,'w',encoding='utf8'),ensure_ascii=False)
print('durasi WAV',round(len(x)/SR,3))
for i,s in enumerate(AL,1):print(i,s['a'],s['b'],s['text'])
