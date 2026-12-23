const {execFile,spawn}=require('child_process');
const {app,desktopCapturer,screen,dialog}=require('electron');
const fs=require('fs'),path=require('path');
const ps=script=>new Promise((ok,no)=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{windowsHide:true,timeout:8000},(e,out)=>e?no(e):ok(out.trim())));
const key=k=>ps(`Add-Type -Name K -Namespace W -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte k,byte s,uint f,System.UIntPtr e);';[W.K]::keybd_event(${k},0,1,[UIntPtr]::Zero);[W.K]::keybd_event(${k},0,3,[UIntPtr]::Zero)`);
const keys={next:0xB0,prev:0xB1,play:0xB3,up:0xAF,down:0xAE,mute:0xAD};
async function screenshot(){
  const d=screen.getPrimaryDisplay(),s=d.scaleFactor;
  const [src]=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:Math.round(d.size.width*s),height:Math.round(d.size.height*s)}});
  const file=path.join(app.getPath('pictures'),`rey-${Date.now()}.png`);
  fs.writeFileSync(file,src.thumbnail.toPNG());
  return file;
}
function typeText(value){
  if(typeof value!=='string'||!value.trim())throw new Error('Teks kosong');
  if(value.length>2000)throw new Error('Teks maksimal 2000 karakter');
  const escaped=escapeSendKeys(value);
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

async function readFile(){
  const result=await dialog.showOpenDialog({title:'Pilih file untuk dibaca Rey',properties:['openFile'],filters:[
    {name:'Dokumen dan gambar',extensions:['pdf','txt','md','markdown','html','htm','csv','json','png','jpg','jpeg','webp']},
    {name:'Semua file',extensions:['*']}
  ]});
  if(result.canceled||!result.filePaths.length)return null;
  const file=result.filePaths[0],ext=path.extname(file).toLowerCase(),stat=fs.statSync(file);
  if(stat.size>15*1024*1024)throw new Error('Ukuran file maksimal 15 MB');
  const binaryTypes={'.pdf':'application/pdf','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
  if(binaryTypes[ext])return {name:path.basename(file),mimeType:binaryTypes[ext],data:fs.readFileSync(file).toString('base64'),kind:'binary'};
  if(!['.txt','.md','.markdown','.html','.htm','.csv','.json'].includes(ext))throw new Error('Format ini belum didukung. Pilih PDF, gambar, TXT, Markdown, HTML, CSV, atau JSON.');
  if(stat.size>1024*1024)throw new Error('Dokumen teks maksimal 1 MB');
  return {name:path.basename(file),kind:'text',content:fs.readFileSync(file,'utf8')};
}
function escapeSendKeys(value){
  return String(value).replace(/[+^%~(){}\[\]]/g,ch=>({
    '+':'{+}','^':'{^}','%':'{%}','~':'{~}','(':'{(}',')':'{)}',
    '{':'{{','}':'}}','[':'{[',']':'{]}'
  }[ch])).replace(/\r?\n/g,'{ENTER}').replace(/'/g,"''");
}
function braveFocusScript(tail){
  return "$p=Get-Process brave -ErrorAction SilentlyContinue | Where-Object {$_.MainWindowHandle -ne 0} | Select-Object -First 1;"+
    "if($p){$w=New-Object -ComObject WScript.Shell;[void]$w.AppActivate($p.Id)}else{Start-Process 'brave';Start-Sleep -Milliseconds 900;$p=Get-Process brave -ErrorAction SilentlyContinue | Where-Object {$_.MainWindowHandle -ne 0} | Select-Object -First 1;if($p){$w=New-Object -ComObject WScript.Shell;[void]$w.AppActivate($p.Id)}};"+
    "Start-Sleep -Milliseconds 120;Add-Type -AssemblyName System.Windows.Forms;"+tail;
}
function braveExecutable(){
  return '$candidates=@("$env:ProgramFiles\\BraveSoftware\\Brave-Browser\\Application\\brave.exe","${env:ProgramFiles(x86)}\\BraveSoftware\\Brave-Browser\\Application\\brave.exe","$env:LOCALAPPDATA\\BraveSoftware\\Brave-Browser\\Application\\brave.exe");'+
    '$exe=$candidates|Where-Object {Test-Path -LiteralPath $_}|Select-Object -First 1;'+
    "if(-not $exe){$cmd=Get-Command brave.exe -ErrorAction SilentlyContinue;if($cmd){$exe=$cmd.Source}};"+
    "if(-not $exe){throw 'Brave Browser tidak ditemukan di komputer ini'};";
}
async function launchBrave(args){
  if(!Array.isArray(args))throw new Error('Argumen Brave tidak valid');
  const quoted=args.map(v=>"'"+String(v).replace(/'/g,"''")+"'").join(",");
  const start=args.length
    ? "Start-Process -FilePath $exe -ArgumentList @("+quoted+") | Out-Null"
    : "Start-Process -FilePath $exe | Out-Null";
  await ps(braveExecutable()+start);
}
async function browserFocus(){
  await launchBrave([]);
}
async function browserTab(){
  await launchBrave(['--new-tab','about:blank']);
}
async function browserUrl(value){
  const url=String(value||'').trim();
  if(!url||url.length>2000)throw new Error('Alamat situs tidak valid');
  const target=/^https?:\/\//i.test(url)?url:'https://'+url;
  await launchBrave(['--new-tab',target]);
}
async function browserSearch(query){
  const q=String(query||'').trim();
  if(!q||q.length>300)throw new Error('Kata pencarian tidak valid');
  return browserUrl('https://www.google.com/search?q='+encodeURIComponent(q));
}
async function executePlan(steps){
  if(!Array.isArray(steps)||steps.length<1||steps.length>6)throw new Error('Rencana tindakan tidak valid');
  const results=[];
  for(const step of steps){
    if(!step||typeof step!=='object')throw new Error('Langkah tidak valid');
    if(step.action==='open'&&step.app==='brave'){
      await browserFocus();results.push('Membuka Brave');
    }else if(step.action==='shortcut'){
      const allowed={ctrl_l:'^l',ctrl_t:'^t'};
      if(!Object.hasOwn(allowed,step.key))throw new Error('Shortcut browser tidak diizinkan');
      await ps(`Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${allowed[step.key]}')`);results.push('Menjalankan shortcut '+step.key+' di Brave');
    }else if(step.action==='type'){
      await typeText(String(step.text||''));results.push('Mengetik di Brave');
    }else if(step.action==='enter'){
      await ps("Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')");results.push('Menekan Enter di Brave');
    }else if(step.action==='wait'){
      const ms=Math.max(300,Math.min(3000,Number(step.ms)||800));
      await new Promise(resolve=>setTimeout(resolve,ms));results.push('Menunggu '+ms+' ms');
    }else{
      throw new Error('Untuk sementara Rey hanya diizinkan mengoperasikan tab Brave.');
    }
  }
  return results;
}
async function run(n){
  if(n==='screenshot')return screenshot();
  if(n==='lock'){
    const child=spawn('rundll32.exe',['user32.dll,LockWorkStation'],{windowsHide:true});
    child.once('error',err=>console.error('Gagal mengunci Windows:',err));
    return 'Perintah kunci layar dikirim ke Windows.';
  }
  if(!Object.hasOwn(keys,n))throw new Error('Aksi sistem tidak dikenal');
  for(let i=0;i<(n==='up'||n==='down'?4:1);i++)await key(keys[n]);
  return 'Kontrol media/suara berhasil dikirim.';
}
const apps={
  brave:'brave',notepad:'notepad.exe',calc:'calc.exe',explorer:'explorer.exe',
  paint:'mspaint.exe',taskmanager:'taskmgr.exe',settings:'ms-settings:',
  cmd:'cmd.exe',powershell:'powershell.exe',vscode:'code'
};
async function open(n){
  if(typeof n!=='string'||!Object.hasOwn(apps,n))throw new Error('Aplikasi tidak ada dalam daftar aman Rey.');
  const target=apps[n].replace(/'/g,"''");
  await ps(`Start-Process '${target}'`);
  return 'Perintah membuka '+n+' berhasil dikirim ke Windows.';
}
module.exports={run,open,ps,typeText,clickAt,searchFiles,readFile,executePlan,browserFocus,browserTab,browserUrl,browserSearch};
