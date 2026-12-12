/* =====================================================================
   ADEGAN CONTOH v5 LOOP — 32-BIT 3/4 TOP-DOWN RPG (SCU = 3 -> tokoh 3x di layar)
   ATURAN (preset):
   1. Seamless loop: tidak ada logo/signature. Frame terakhir menyambung ke frame pertama lewat crossfade LOOP_X dtk
      (otomatis di blok LOOP di bawah). Adegan PERTAMA harus boleh digambar dengan lt/t NEGATIF (pre-roll): jangan
      pakai Math.random, jangan bergantung pada state luar. Adegan TERAKHIR berakhir di DUR+1 (b), semua teks/chip
      adegan terakhir sudah selesai sebelum DUR-LOOP_X.
   2. Semua narasi = adegan animasi RPG. Kartu RPG (kit CARD_* di atas: CARD_BARS, CARD_STAT, CARD_GAUGE,
      CARD_QUEST, CARD_TICKER, MAP_IDN) dan teks (CHIP atas, LB2 bawah) HANYA untuk menguatkan angka/data/peta;
      adegan tanpa data tidak diberi kartu. CHIP + LB2 boleh berdampingan (3-5 kata). Kutipan ucapan karakter
      WAJIB memakai DLG (kotak dialog) dan DLG berdiri sendiri (tanpa CHIP/LB2); tokoh tetap di atas y=190.
      Tanpa TAG di atas tokoh.
   3. Tokoh manusia tidak boleh diam: TS() otomatis mengangguk, menggeser kaki, dan berbalik kanan/kiri; untuk jalan
      pakai WALK(nama,x0,x1,lt,t0,dur,gy). `still:true` diabaikan untuk manusia.
   4. Tidak ada yang bertumpuk: sprite, ikon, kendaraan, dan properti (DESK34/CHAIR34/STAGE34/PODIUM34/CABINET34/
      TREE34/SHOP34) dan kartu RPG tidak boleh saling menutupi; kartu hanya di area kosong (BG.ubin/BG.peta cocok). Jarak tokoh sebelah-menyebelah >= 34 satuan, tokoh yang
      berdiri di depan meja memakai gy >= bawah meja + tinggi sprite (32). Jalur jalan tidak memotong tokoh lain.
   5. Dunia rapi: satu meja = satu meja, panggung di lantai (hanya PODIUM34 yang boleh di atas panggung),
      benda kecil (laptop, ikon) di atas meja tidak menutupi benda lain. Urutan gambar: BG -> belakang (gy kecil)
      -> depan (gy besar) -> meja/podium depan -> efek.
   6. Latar tiap adegan berbeda dari tetangganya (termasuk adegan terakhir vs pertama).
   ===================================================================== */

/* ---------- ADEGAN 1 (hook) — kota: pekerja berjalan, kartu QUEST menguatkan isu. CHIP + LB2. ---------- */
SCU=3;
SC(SCS[0],SCS[1],(lt,t)=>{
  BG.kota(t,lt);
  TS('mobil_dinas',-30+lt*30,t,{gy:186});
  WALK('pekerja_proyek',30,214,lt,0.3,5.4,130);
  WALK('ibu_warga',214,40,lt,0.3,5.4,248);
  if(lt>1.8)CARD_QUEST(146,188,96,'QUEST BARU','JUDUL ISU',clamp((lt-1.8)/.3));
});
CHIP(CX+28,CY+8,CW-56,Wd(1,'template'),SCS[1],'JUDUL ISU CONTOH',C.yel,34);
LB2(SCS[0],SCS[1],LM('HOOK: ISU UTAMA.',C.yel,44));

/* ---------- ADEGAN 2 — peta + rute kapal + kartu bar data (gaya peta impor). CHIP + LB2. ---------- */
SCU=3;
SC(SCS[1],SCS[2],(lt,t)=>{
  BG.peta(t);
  MAP_IDN(18,38,2,t);
  DOTL(12,146,166,146,'#fae06b',t,1);
  SHIP(22+((lt*18)%126),142,1,false);
  TS('pabrik',208,t,{gy:160});
  CARD_BARS(14,166,224,'KARTU DATA CONTOH',[{label:'DATA A: 31 UNIT',v:clamp((lt-1)/4)*.62,col:'#e8b332'},{label:'DATA B: 52 UNIT',v:clamp((lt-2)/4)*.88,col:'#eb6363'}]);
});
CHIP(CX+28,CY+8,CW-56,Wd(2,'angka'),SCS[2],'ANGKA CONTOH 31 + 52',C.yel,34);
LB2(SCS[1],SCS[2],LM('PETA DAN KARTU DATA.',C.yel,44));

/* ---------- ADEGAN 3 — kantor data: kartu bar, kartu stat, gauge; tokoh di depan meja. CHIP merah + LB2. ---------- */
SCU=3;
SC(SCS[2],SCS[3],(lt,t)=>{
  BG.ubin(t);
  const sh=clamp((lt-1.5)/3);
  CARD_BARS(12,84,228,'BAR DATA CONTOH',[{label:'NILAI CONTOH: 261 T',v:.8*(1-.25*sh),col:sh>.5?'#eb6363':'#579c49'}]);
  DESK34(14,160,100,18,14);
  TS('laptop',48,t,{gy:166});
  TS('pejabat_jas',62,t,{gy:238});
  CARD_STAT(134,146,106,[{txt:'KURS: CONTOH',col:'#f4f6fa'},{txt:'NILAI: 75',col:'#fae06b'}]);
  CARD_GAUGE(134,196,106,56,'TEKANAN CONTOH',lt>3.5?.78:.42,t);
});
CHIP(CX+28,CY+8,CW-56,Wd(3,'angka'),SCS[3],'ANGKA TURUN 11 PERSEN',C.red,34);
LB2(SCS[2],SCS[3],LM('KARTU MENGUATKAN DATA.',C.yel,44));

/* ---------- ADEGAN 4 — kutipan ucapan: KOTAK DIALOG (DLG) berdiri sendiri, tokoh di atas y=190. ---------- */
SCU=3;
SC(SCS[3],SCS[4],(lt,t)=>{
  BG.perpus(t);
  TS('juru_bicara',104,t,{gy:176});
  TS('jurnalis',150,t,{gy:176,flip:true});
});
DLG(SCS[3]+0.2,SCS[4],'JURU BICARA','Apakah langkah ini sudah cukup?');

/* ---------- ADEGAN 5 (penutup, menyambung ke adegan 1) — taman: warga bergerak. Tanpa kartu. ---------- */
SCU=3;
SC(SCS[4],DUR+1,(lt,t)=>{
  BG.taman(t);
  TS('petani',56,t,{gy:186});
  TS('mahasiswa',126,t,{gy:186,flip:true});
  TS('nelayan',196,t,{gy:186});
  WALK('jurnalis',192,64,lt,0.5,5,240);
});

