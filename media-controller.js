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
module.exports={run,open,ps};
