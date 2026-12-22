const {execFile,spawn}=require('child_process');
const {app,desktopCapturer,screen}=require('electron');
const fs=require('fs'),path=require('path');
const ps=script=>new Promise((ok,no)=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{windowsHide:true,timeout:8000},(e,out)=>e?no(e):ok(out.trim())));
const key=k=>ps(`Add-Type -Name K -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k,byte s,uint f,System.UIntPtr e);';[W.K]::keybd_event(${k},0,1,[UIntPtr]::Zero);[W.K]::keybd_event(${k},0,3,[UIntPtr]::Zero)`);
const keys={next:0xB0,prev:0xB1,play:0xB3,up:0xAF,down:0xAE,mute:0xAD};
async function screenshot(){
  const d=screen.getPrimaryDisplay(),s=d.scaleFactor;
  const [src]=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:Math.round(d.size.width*s),height:Math.round(d.size.height*s)}});
  fs.writeFileSync(path.join(app.getPath('pictures'),`rey-${Date.now()}.png`),src.thumbnail.toPNG());
}
function typeText(value){
  if(typeof value!=='string'||!value.trim())throw new Error('Teks kosong');
  if(value.length>2000)throw new Error('Teks maksimal 2000 karakter');
  const escaped=value.replace(/[+^%~(){}\\[\\]]/g,ch=>({'+':'{+}','^':'{^}','%':'{%}','~':'{~}','(':'{(}',')':'{)}','{':'{{','}':'}}','[':'{[',']':'{]}'}[ch])).replace(/\r?\n/g,'{ENTER}').replace(/'/g,"''");
  return ps(`Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${escaped}')`);
}
function clickAt(x,y){
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>10000||y>10000)throw new Error('Koordinat klik tidak valid');
  return ps(`Add-Type -Name Mouse -Namespace Rey -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int X,int Y); [DllImport("user32.dll")] public static extern void mouse_event(uint f,uint x,uint y,uint d,UIntPtr e);'; [Rey.Mouse]::SetCursorPos(${x},${y})|Out-Null; [Rey.Mouse]::mouse_event(2,0,0,0,[UIntPtr]::Zero); [Rey.Mouse]::mouse_event(4,0,0,0,[UIntPtr]::Zero)`);
}
async function searchFiles(query){
  if(typeof query!=='string'||!query.trim())throw new Error('Kata pencarian kosong');
  if(query.length>160)throw new Error('Kata pencarian terlalu panjang');
  await ps(`Start-Process explorer.exe -ArgumentList ('search-ms:query='+[uri]::EscapeDataString('${query.replace(/'/g,"''")}'))`);
}
async function executePlan(steps){
  if(!Array.isArray(steps)||steps.length<1||steps.length>6)throw new Error('Rencana tindakan tidak valid');
  const results=[];
  for(const step of steps){
    if(!step||typeof step!=='object')throw new Error('Langkah tidak valid');
    if(step.action==='open'){
      if(!Object.hasOwn(apps,step.app))throw new Error('Aplikasi tidak diizinkan');
      await open(step.app);results.push('Membuka '+step.app);
    }else if(step.action==='type'){
      await typeText(String(step.text||''));results.push('Mengetik teks');
    }else if(step.action==='enter'){
      await ps("Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')");results.push('Menekan Enter');
    }else if(step.action==='shortcut'){
      const allowed={ctrl_l:'^l',ctrl_t:'^t',ctrl_f:'^f'};
      if(!Object.hasOwn(allowed,step.key))throw new Error('Shortcut tidak diizinkan');
      await ps(`Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${allowed[step.key]}')`);results.push('Menjalankan shortcut '+step.key);
    }else if(step.action==='wait'){
      const ms=Math.max(300,Math.min(3000,Number(step.ms)||800));
      await new Promise(resolve=>setTimeout(resolve,ms));results.push('Menunggu '+ms+' ms');
    }else if(step.action==='searchFiles'){
      await searchFiles(String(step.query||''));results.push('Mencari file');
    }else if(step.action==='youtube'){
      const q=String(step.query||'').trim();
      if(!q||q.length>160)throw new Error('Pencarian YouTube tidak valid');
      const {shell}=require('electron');await shell.openExternal('https://www.youtube.com/results?search_query='+encodeURIComponent(q));results.push('Membuka pencarian YouTube');
    }else{
      throw new Error('Jenis tindakan tidak diizinkan: '+String(step.action));
    }
  }
  return results;
}
async function run(n){
  if(n==='screenshot')return screenshot();
  if(n==='lock')return spawn('rundll32.exe',['user32.dll,LockWorkStation']);
  if(keys[n])for(let i=0;i<(n==='up'||n==='down'?4:1);i++)await key(keys[n]);
}
const apps={chrome:'chrome','vs code':'code',explorer:'explorer',notepad:'notepad',kalkulator:'calc',spotify:'spotify:'};
async function open(n){
  if(!Object.hasOwn(apps,n))throw new Error('Tidak diizinkan');
  await ps(`Start-Process '${apps[n]}'`);
}
module.exports={run,open,ps,typeText,clickAt,searchFiles,executePlan};
