export function createHandler(r){
  const voices={imut:'imut',dewasa:'dewasa',berat:'dewasa',tante:'dewasa',normal:'normal'};
  const action=(before,fn,after)=>r.action(before,fn,after);

  // Koreksi typo ringan untuk kata kerja dan nama situs yang umum.
  const aliases={
    bukain:'buka', bukak:'buka', buk:'buka', bukaa:'buka', bukainnya:'buka',
    puterin:'putar', putarin:'putar',
    browser:'brave', brvae:'brave',
    carii:'cari', carikan:'cari', nyari:'cari', telusuri:'cari', searchh:'search',
    tabbaruu:'tabbaru', tabbru:'tabbaru',
    yt:'youtube', yutub:'youtube', youtub:'youtube',
    ig:'instagram', instgram:'instagram', instagran:'instagram', instagrm:'instagram',
    gogle:'google', googl:'google', facebok:'facebook', twiter:'twitter',
    tiktokk:'tiktok', tokopediaa:'tokopedia', shopee:'shopee'
  };
  const sites={
    youtube:'https://www.youtube.com', instagram:'https://www.instagram.com',
    google:'https://www.google.com', facebook:'https://www.facebook.com',
    twitter:'https://x.com', x:'https://x.com', tiktok:'https://www.tiktok.com',
    github:'https://github.com', gmail:'https://mail.google.com',
    whatsapp:'https://web.whatsapp.com', wikipedia:'https://www.wikipedia.org',
    reddit:'https://www.reddit.com', discord:'https://discord.com/app',
    tokopedia:'https://www.tokopedia.com', shopee:'https://shopee.co.id',
    chatgpt:'https://chatgpt.com', openai:'https://openai.com', canva:'https://www.canva.com',
    pinterest:'https://www.pinterest.com', netflix:'https://www.netflix.com', spotify:'https://open.spotify.com'
  };
  const distance=(a,b)=>{
    const row=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      let prev=row[0];row[0]=i;
      for(let j=1;j<=b.length;j++){
        const v=row[j];
        row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));
        prev=v;
      }
    }
    return row[b.length];
  };
  const fixWord=w=>{
    if(aliases[w])return aliases[w];
    const keys=['buka','cari','search','tabbaru','youtube','instagram','google','facebook','twitter','tiktok','github','gmail','whatsapp','wikipedia','reddit','discord','tokopedia','shopee','chatgpt','openai','canva','pinterest','netflix','spotify'];
    let best=w,score=3;
    for(const k of keys){
      const d=distance(w,k),limit=k.length<7?1:2;
      if(d<=limit&&d<score){best=k;score=d;}
    }
    return best;
  };
  const normalize=s=>String(s||'').toLowerCase()
    .replace(/[.,!?~]/g,' ').replace(/\b(o+i+|u+y+|rey|aku|kamu|bisa|mau|tolong|dong|ya|sayang|please)\b/g,' ')
    .replace(/\s+/g,' ').trim().split(' ').map(fixWord).join(' ');
  const openSite=(site,newTab)=>{
    const url=sites[site]||(/^https?:\/\//i.test(site)?site:/^[\w-]+(?:\.[\w-]+)+(?:\/.*)?$/.test(site)?'https://'+site:'https://'+site+'.com');
    return action('Siap, aku buka '+site+' di Brave ya~',()=>{
      // browserUrl sudah membuka tepat satu tab baru; jangan buka tab dua kali.
      return r.call('browserUrl',url);
    },site+' sudah kubuka di Brave~');
  };
  const table=[
    [/^suara (imut|dewasa|berat|tante|normal)$/,m=>r.setVoice(voices[m[1]])],
    [/^(?:baca|bacakan|ringkas) (?:file|dokumen)$/,()=>r.readFile()],
    [/^ganti( baju| karakter| kostum)?$/,()=>r.swap()],
    [/^(gedein|perbesar)$/,()=>r.scale(1.15)],
    [/^(kecilin|perkecil)$/,()=>r.scale(1/1.15)],
    [/^(ukuran normal|reset ukuran)$/,()=>r.scale(0)],
    [/^(diam|stop bicara|jangan berisik)$/,()=>r.silence()],
    [/^(sembunyi dulu|ngumpet|pergi dulu)$/,()=>r.hide()],
    [/^(muncul( lagi)?|sini)$/,()=>r.appear()],
    [/^reset posisi$/,()=>r.reset()],
    [/^(jangan lihat layar( dulu)?|tutup mata)$/,()=>r.eye(false)],
    [/^(boleh lihat layar lagi|buka mata)$/,()=>r.eye(true)],
    [/^jam berapa( sekarang)?$/,()=>r.say(`Sekarang jam ${new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}, sayang~`)],
    [/^(?:set timer|atur timer) (\d+) (menit|jam)$/,m=>r.remind('waktunya habis',+m[1],m[2])],
    [/^(?:ingetin|ingatkan) (?:aku )?(.+?) (\d+) (menit|jam)(?: lagi)?$/,m=>r.remind(m[1],+m[2],m[3])],
    [/^(?:lihat pengingat|daftar pengingat|pengingatku)$/,()=>r.listReminders()]
  ];
  return text=>{
    const t=normalize(text);
    if(!t)return false;

    for(const [re,fn] of table){const hit=t.match(re);if(hit)return fn(hit)??true;}

    // Perintah Windows lokal: tidak membutuhkan Gemini atau koneksi internet.
    const desktopApps={
      notepad:'notepad',catatan:'notepad',calculator:'calculator',kalkulator:'calculator',
      explorer:'explorer','file explorer':'explorer',pengaturan:'settings',settings:'settings',
      'task manager':'taskmanager','pengelola tugas':'taskmanager',paint:'paint',chrome:'chrome',edge:'edge'
    };
    let appMatch=t.match(/^(?:buka|jalankan|nyalakan) (notepad|catatan|calculator|kalkulator|explorer|file explorer|pengaturan|settings|task manager|pengelola tugas|paint|chrome|edge)$/);
    if(appMatch){
      const app=desktopApps[appMatch[1]];
      return action('Siap, aku buka '+appMatch[1]+' ya~',()=>r.call('openApp',app),appMatch[1]+' sudah kubuka~');
    }

    // Kontrol media dan Windows dilakukan melalui daftar aksi yang diizinkan.
    if(/^(?:volume naik|naikkan volume|besarkan volume|besarin suara)$/.test(t))
      return action('Siap, aku besarkan volumenya~',()=>r.call('runAction','up'),'Volume sudah dinaikkan~');
    if(/^(?:volume turun|turunkan volume|kecilkan volume|kecilin suara)$/.test(t))
      return action('Siap, aku kecilkan volumenya~',()=>r.call('runAction','down'),'Volume sudah diturunkan~');
    if(/^(?:mute|bisukan suara|matikan suara)$/.test(t))
      return action('Oke, aku bisukan dulu~',()=>r.call('runAction','mute'),'Suara sudah dibisukan~');
    if(/^(?:putar|lanjutkan musik|play musik)$/.test(t))
      return action('Siap, aku lanjutkan media~',()=>r.call('runAction','play'),'Media sudah diperintahkan untuk diputar~');
    if(/^(?:pause|jeda musik|hentikan sementara)$/.test(t))
      return action('Oke, aku jeda dulu~',()=>r.call('runAction','pause'),'Media sudah dijeda~');
    if(/^(?:lagu berikutnya|next|next lagu)$/.test(t))
      return action('Siap, lagu berikutnya~',()=>r.call('runAction','next'),'Perintah lagu berikutnya sudah dikirim~');
    if(/^(?:lagu sebelumnya|previous|previous lagu|back|back lagu)$/.test(t))
      return action('Siap, kembali ke lagu sebelumnya~',()=>r.call('runAction','previous'),'Perintah lagu sebelumnya sudah dikirim~');
    if(/^(?:ambil screenshot|screenshot|tangkapan layar)$/.test(t))
      return action('Sebentar, aku ambil tangkapan layar~',()=>r.call('runAction','screenshot'),'Screenshot sudah disimpan di folder Pictures~');
    if(/^(?:kunci layar|lock screen|kunci komputer)$/.test(t))
      return action('Oke, aku kunci layar sekarang~',()=>r.call('runAction','lock'),'Perintah kunci layar sudah dijalankan~');

    // Pencarian file lokal tidak mengirim kata kunci ke internet.
    let localSearch=t.match(/^(?:cari|temukan) file (.+)$/);
    if(localSearch)
      return action('Siap, aku cari file '+localSearch[1]+' di Windows~',()=>r.call('searchFiles',localSearch[1]),'Pencarian file Windows sudah kubuka~');

    // Fokus ke Brave tanpa membuat tab tambahan.
    if(/^(?:buka|jalankan) brave$/.test(t))
      return action('Siap, aku buka Brave ya~',()=>r.call('browserFocus'),'Brave sudah siap~');

    // Buka tab kosong.
    if(/^(?:buka |buat )?(?:tab baru|tab kosong|tabbaru)$/.test(t))
      return action('Siap, aku buka tab baru di Brave~',()=>r.call('browserTab'),'Tab baru sudah terbuka~');

    // Tab baru lalu cari kata/frasa.
    let m=t.match(/^(?:buka )?(?:tab baru|tab kosong|tabbaru) dan (?:cari|search) (.+)$/);
    if(m)return action('Siap, aku buka tab baru lalu cari di Brave~',()=>{
      return r.call('browserSearch',m[1]);
    },'Hasil pencariannya sudah kubuka di tab baru~');

    // Gabungkan permintaan membuka YouTube, mencari lagu, lalu memutarnya.
    // Frasa tindakan terakhir tidak boleh ikut menjadi kata pencarian.
    m=t.match(/^(?:buka )?youtube (?:dan|terus|lalu|kemudian) (?:cari|search) (.+?) (?:dan )?(?:langsung )?(?:putar|putarkan|mainkan|play|dengarkan|setel)(?: lagunya| lagu itu| itu)?$/);
    if(m){
      const query=m[1].replace(/^(?:lagu )/,'').trim();
      return action('Siap, aku cari lagu '+query+' di YouTube~',()=>{
        return r.call('browserUrl','https://www.youtube.com/results?search_query='+encodeURIComponent(query));
      },'Hasil lagu '+query+' sudah kubuka di YouTube. Pilih video pertama untuk mulai memutar.');
    }

    // Permintaan memutar/mendengarkan lagu di YouTube diarahkan ke hasil lagu.
    // Browser membuka hasil pencarian; pemutaran otomatis belum dijamin.
    m=t.match(/^(?:tolong )?(?:putar|putarkan|mainkan|play|dengarkan|setel) (?:saya |aku )?(?:lagu )?(.+?) (?:di|lewat|melalui) youtube$/);
    if(m)return action('Siap, aku carikan lagu '+m[1]+' di YouTube~',()=>{
      return r.call('browserUrl','https://www.youtube.com/results?search_query='+encodeURIComponent(m[1]+' lagu'));
    },'Hasil lagu '+m[1]+' sudah kubuka di YouTube~');

    m=t.match(/^(?:tolong )?(?:putar|putarkan|mainkan|play|dengarkan|setel) (?:saya |aku )?(?:lagu )?(.+)$/);
    if(m)return action('Siap, aku carikan '+m[1]+' di YouTube~',()=>{
      return r.call('browserUrl','https://www.youtube.com/results?search_query='+encodeURIComponent(m[1]+' lagu'));
    },'Hasil pencarian lagu sudah kubuka di YouTube~');

    // Pahami urutan tindakan dengan penghubung bahasa sehari-hari.
    // Contoh: "bukain YouTube, terus cari lagu viral".
    m=t.match(/^(?:buka )?youtube (?:dan|terus|lalu|kemudian) (?:cari|search) (.+)$/);
    if(m)return action('Siap, aku cari '+m[1]+' langsung di YouTube~',()=>{
      return r.call('browserUrl','https://www.youtube.com/results?search_query='+encodeURIComponent(m[1]));
    },'Hasil pencarian YouTube sudah kubuka~');

    m=t.match(/^(?:cari|search) (.+?) (?:di|lewat|melalui) youtube$/);
    if(m)return action('Siap, aku cari '+m[1]+' di YouTube~',()=>{
      return r.call('browserUrl','https://www.youtube.com/results?search_query='+encodeURIComponent(m[1]));
    },'Hasil pencarian YouTube sudah kubuka~');

    // Buka beberapa situs sekaligus dalam tab terpisah.
    m=t.match(/^(?:buka|kunjungi) (.+)$/);
    if(m&&/\s+(?:dan|,|&)\s+/.test(m[1])){
      const requested=m[1].split(/\s+(?:dan|,|&)\s+/).map(s=>s.trim()).filter(Boolean);
      const urls=requested.map(site=>sites[site]||(/^[\w-]+(?:\.[\w-]+)+(?:\/.*)?$/.test(site)?'https://'+site:null));
      if(requested.length>=2&&requested.length<=5&&urls.every(Boolean)){
        return action('Siap, aku buka '+requested.join(' dan ')+' di tab terpisah ya~',async()=>{
          for(const url of urls)await r.call('browserUrl',url);
        },'Semua situs sudah kubuka~');
      }
    }

    // Cari menggunakan tab baru.
    m=t.match(/^(?:cari|search) (.+) di tab baru$/);
    if(m)return action('Siap, aku cari di tab baru Brave~',()=>{
      return r.call('browserSearch',m[1]);
    },'Hasil pencariannya sudah kubuka di tab baru~');

    // Cari di tab aktif Brave.
    m=t.match(/^(?:cari|search) (.+?)(?: di brave| lewat brave)?$/);
    if(m)return action('Siap, aku cari lewat Brave~',()=>r.call('browserSearch',m[1]),'Hasil pencariannya sudah kubuka~');

    // Buka alamat langsung.
    m=t.match(/^(?:buka|kunjungi) (https?:\/\/\S+|[\w-]+(?:\.[\w-]+)+(?:\/\S*)?)(?: di tab baru)?$/);
    if(m)return openSite(m[1],/ di tab baru$/.test(t));

    if(/^buka google maps(?: di tab baru)?$/.test(t))
      return openSite('https://maps.google.com',/ di tab baru$/.test(t));

    // Buka situs yang dikenal, termasuk alias/typo.
    m=t.match(/^(?:buka|jalankan|kunjungi) ([a-z0-9-]+)(?: di (?:tab )?baru)?$/);
    if(m)return openSite(m[1],/ di (?:tab )?baru$/.test(t));

    // Frasa percakapan sederhana seperti "tolong bukain IG tab baru".
    m=t.match(/^(?:aku mau |tolong )?(?:buka|kunjungi) ([a-z0-9-]+) (?:tab baru|di tab baru)$/);
    if(m)return openSite(m[1],true);

    return false;
  };
}
