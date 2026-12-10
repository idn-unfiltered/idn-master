"""Render MP4, bisa dilanjutkan. Pakai: python3 render.py FOLDER_EPISODE [--budget=270]
Jalankan di latar DEPAN. Exit code 3 = belum selesai, ulangi perintah yang sama."""
import sys,os,json,time,math,hashlib,subprocess,shutil
from pathlib import Path
E=Path(sys.argv[1]).resolve();budget=270
for a in sys.argv[2:]:
    if a.startswith('--budget='):budget=int(a.split('=')[1])
start=time.time();FPS=30;CH=150
html=E/'index_reel.html';ep=json.load(open(E/'episode.json',encoding='utf8'))
dur=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(E/'mix.wav')]))
total=math.ceil(dur*FPS-1e-6)
P=E/('parts_'+hashlib.md5(html.read_bytes()).hexdigest()[:8]);P.mkdir(exist_ok=True)
JS=r"""
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs');
const [url,dir,total,ch,k,n,deadline]=process.argv.slice(2);
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1080,height:1920}});
await p.goto(url);await p.evaluate(async()=>{await document.fonts.load('800 30px IU');await document.fonts.ready;await VREADY});
let longest=0;
for(let c=+k;c*ch<+total;c+=+n){
 const out=`${dir}/part_${String(c).padStart(4,'0')}.mp4`;if(fs.existsSync(out))continue;
 if(Date.now()/1000+longest*1.2>+deadline)break;
 const t0=Date.now(),tmp=out+'.tmp.mp4';
 const f=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate','30','-i','-','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p',tmp],{stdio:['pipe','inherit','inherit']});
 const done=new Promise((r,j)=>f.on('close',x=>x?j(new Error('ffmpeg '+x)):r()));
 for(let i=c*ch;i<Math.min((c+1)*ch,+total);i++){await p.evaluate(t=>renderFrame(t),i/30);
  if(!f.stdin.write(await p.screenshot({type:'jpeg',quality:94})))await new Promise(r=>f.stdin.once('drain',r));}
 f.stdin.end();await done;fs.renameSync(tmp,out);longest=Math.max(longest,(Date.now()-t0)/1000);}
await b.close()})().catch(e=>{console.error(e);process.exit(1)});
"""
(P/'worker.js').write_text(JS)
env=dict(os.environ,NODE_PATH=subprocess.check_output(['npm','root','-g'],text=True).strip())
n=max(1,min(4,os.cpu_count() or 1))
procs=[subprocess.Popen(['node',str(P/'worker.js'),html.as_uri()+'?render',str(P),str(total),str(CH),str(k),str(n),str(start+budget)],env=env) for k in range(n)]
failed=False
for p in procs:
    try:failed|=p.wait(timeout=max(1,start+budget+15-time.time()))!=0
    except subprocess.TimeoutExpired:p.kill()
parts=[P/f'part_{c:04d}.mp4' for c in range(math.ceil(total/CH))]
have=sum(q.exists() for q in parts)
print(f'potongan {have}/{len(parts)}')
if failed:sys.exit('worker gagal; lihat error di atas')
if have<len(parts):sys.exit(3)
(P/'list.txt').write_text(''.join(f"file '{q.name}'\n" for q in parts))
out=E/(ep['title'].replace('/','-')+'.mp4')
subprocess.run(['ffmpeg','-y','-v','error','-f','concat','-safe','0','-i',str(P/'list.txt'),'-i',str(E/'mix.wav'),'-c:v','copy','-c:a','aac','-b:a','192k','-movflags','+faststart',str(out)],check=True)
print(subprocess.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate:format=duration','-of','compact',str(out)],text=True))
shutil.rmtree(P);print('OK',out)
