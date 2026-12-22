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
    [/^buka (?:aplikasi )?(chrome|vs code|explorer|notepad|kalkulator|spotify|whatsapp)$/,m=>action(`Siap sayang, aku bukain ${m[1]} sekarang!`,()=>r.call('open',m[1]),`${m[1]} udah kebuka ya sayang!`)],
    [/^(?:buka|bukain) (?:file )?folder(?: berkas)?$/,()=>action('Siap sayang, aku bukain File Explorer ya~',()=>r.call('open','explorer'),'Foldernya sudah kubuka ya sayang~')],
    [/^(?:puterin lagu|buka youtube) (.+)$/,m=>action('Siap sayang, aku cariin ya~',()=>r.call('youtube',m[1]),'Udah aku bukain di YouTube ya sayang~')],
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
