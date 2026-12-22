export function createHandler(r){
  const voices={imut:'imut',dewasa:'dewasa',berat:'dewasa',tante:'dewasa',normal:'normal'};
  const action=(before,fn,after)=>r.action(before,fn,after);
  const media=(k,msg)=>action('Oke sayang, sebentar ya~',()=>r.call('media',k),msg);
  const table=[
    [/^suara (imut|dewasa|berat|tante|normal)$/,m=>r.setVoice(voices[m[1]])],
    [/^ganti( baju| karakter)?$/,()=>r.swap()],
    [/^(gedein|perbesar)$/,()=>r.scale(1.15)],
    [/^(kecilin|perkecil)$/,()=>r.scale(1/1.15)],
    [/^(ukuran normal|reset ukuran)$/,()=>r.scale(0)],
    [/^(diam|stop bicara|jangan berisik)$/,()=>r.silence()],
    [/^(sembunyi dulu|ngumpet|pergi dulu)$/,()=>r.hide()],
    [/^(muncul( lagi)?|sini)$/,()=>r.appear()],
    [/^reset posisi$/,()=>r.reset()],
    [/^(jangan lihat layar( dulu)?|tutup mata)$/,()=>r.eye(false)],
    [/^(boleh lihat layar lagi|buka mata)$/,()=>r.eye(true)],
    [/^(next( video| lagu)?|skip|lagu selanjutnya)$/,()=>media('next','Udah aku gantiin ya sayang~')],
    [/^(back( lagu)?|(lagu|video) sebelumnya)$/,()=>media('prev','Udah balik ke sebelumnya ya sayang~')],
    [/^(pause|jeda|stop lagu|lanjutin lagu|play)$/,()=>media('play','Udah ya sayang~')],
    [/^(besar(in)? volume|volume naik)$/,()=>media('up','Volumenya udah naik ya sayang~')],
    [/^(kecil(in)? volume|volume turun)$/,()=>media('down','Volumenya udah turun ya sayang~')],
    [/^(mute|bisuin)$/,()=>media('mute','Udah ya sayang~')],
    [/^screenshot$/,()=>media('screenshot','Screenshotnya ada di folder Pictures, sayang~')],
    [/^(kunci layar|lock pc)$/,()=>media('lock','Udah aku kunci ya sayang~')],
    [/^(?:buka|jalankan) brave$/,()=>action('Siap sayang, aku bukain Brave ya~',()=>r.call('open','brave'),'Brave sudah kubuka ya sayang~')],
    [/^(?:buka|buat) (?:tab baru|tab kosong)$/,()=>action('Siap, aku buka tab baru di Brave~',()=>r.call('browserTab'),'Tab baru sudah terbuka ya~')],
    [/^(?:buka )?(?:tab baru|tab kosong) dan (?:cari|search) (.+)$/,m=>action('Siap, aku buka tab baru lalu cari di Brave ya~',async()=>{await r.call('browserTab');await r.call('browserSearch',m[1]);},'Tab baru dan pencariannya sudah kubuka di Brave ya~')],
    [/^(?:buka|kunjungi) (https?:\/\/\S+|[\w-]+(?:\.[\w-]+)+(?:\/\S*)?)$/,m=>action('Siap, aku buka di Brave ya~',()=>r.call('browserUrl',m[1]),'Situsnya sudah kubuka di Brave ya~')],
    [/^(?:cari|search) (.+?)(?: di brave| lewat brave)?$/,m=>action('Siap, aku carikan lewat Brave ya~',()=>r.call('browserSearch',m[1]),'Hasil pencariannya sudah kubuka di Brave ya~')],
    [/^buka youtube di tab baru$/,()=>action('Siap, aku buka YouTube di tab baru ya~',async()=>{await r.call('browserTab');await r.call('browserUrl','https://www.youtube.com');},'YouTube sudah kubuka di tab baru ya~')],
    [/^buka instagram(?: di tab baru)?$/,m=>action('Siap, aku buka Instagram di Brave ya~',async()=>{if(m[0].includes('tab baru'))await r.call('browserTab');await r.call('browserUrl','https://www.instagram.com');},'Instagram sudah kubuka di Brave ya~')],
    [/^buka youtube(?: (.+))?$/,m=>action('Siap sayang, aku bukain YouTube di Brave ya~',()=>r.call('browserUrl',m[1]?'https://www.youtube.com/results?search_query='+encodeURIComponent(m[1]):'https://www.youtube.com'),'YouTube sudah kubuka di Brave ya~')],
    [/^jam berapa( sekarang)?$/,()=>r.say(`Sekarang jam ${new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}, sayang~`)],
    [/^set timer (\d+) (menit|jam)$/,m=>r.remind('waktunya habis',+m[1],m[2])],
    [/^ingetin (?:aku )?(.+?) (\d+) (menit|jam)(?: lagi)?$/,m=>r.remind(m[1],+m[2],m[3])]
  ];
  return text=>{
    const raw=String(text||'').trim();
    let m=raw.match(/^ketik\s+([\s\S]+)$/i);
    if(m){action('Siap, aku ketikkan ya~',()=>r.call('typeText',m[1]),'Teksnya sudah aku ketik.');return true;}
    m=raw.match(/^(cari|search) file (.+)$/i);
    if(m){action('Aku cari file-nya dulu ya~',()=>r.call('searchFiles',m[2]),'Hasil pencariannya sudah kubuka.');return true;}
    m=raw.match(/^klik (\d{1,5})[ ,]+(\d{1,5})$/i);
    if(m){action('Oke, aku klik koordinat itu ya~',()=>r.call('clickAt',{x:+m[1],y:+m[2]}),'Sudah aku klik.');return true;}
    const t=raw.toLowerCase().replace(/[.,!?~]/g,' ').replace(/\b(o+i+|u+y+|tolong|dong|ya|sayang)\b/g,' ').replace(/\s+/g,' ').trim();
    for(const [re,fn] of table){const m=t.match(re);if(m){return fn(m)??true;}}
    return false;
  };
}
