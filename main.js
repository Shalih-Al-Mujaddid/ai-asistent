const {app,BrowserWindow,Tray,Menu,nativeImage,globalShortcut,ipcMain,screen,shell}=require('electron');
const fs=require('fs'),path=require('path'),http=require('http'),readline=require('readline');
const media=require('./media-controller'),watcher=require('./screen-watcher'),memory=require('./memory-manager'),ai=require('./ai-client');
let win,tray;
const terminalPending=new Map();let terminalSeq=0;

app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
if(!app.requestSingleInstanceLock())app.quit();
const send=m=>win&&win.webContents.send('rey',m);
let pendingAuthUrl=null;
const authCallback=url=>{if(!url||!url.startsWith('rey://auth/callback'))return;pendingAuthUrl=url;if(win)win.webContents.send('rey-auth',url);};
app.setAsDefaultProtocolClient('rey');
app.on('open-url',(event,url)=>{event.preventDefault();authCallback(url);});
const show=()=>{win.showInactive();send('show');};
const autostart=on=>app.setLoginItemSettings({openAtLogin:on,path:process.execPath,args:app.isPackaged?[]:[`"${app.getAppPath()}"`]});

async function tts({text,pitch,rate}){
  const {MsEdgeTTS,OUTPUT_FORMAT}=require('msedge-tts');
  const t=new MsEdgeTTS();
  await t.setMetadata('id-ID-GadisNeural',OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const {audioStream}=t.toStream(text.replace(/&/g,'dan').replace(/[<>]/g,' '),{pitch,rate});
  return new Promise((ok,no)=>{const c=[];const to=setTimeout(()=>no(new Error('timeout')),8000);
    audioStream.on('data',d=>c.push(d));audioStream.on('error',no);
    audioStream.on('end',()=>{clearTimeout(to);ok(Buffer.concat(c));});});
}
const assets=path.join(__dirname,'assets');
const api={
  tts,
  models:()=>fs.readdirSync(assets).filter(f=>/\.vrm$/i.test(f)).sort(),
  model:n=>fs.readFileSync(path.join(assets,path.basename(n))),
  memory:()=>memory.load(),
  save:p=>memory.save(p),
  ask:o=>ai.ask(o),
  transcribe:b=>ai.transcribe(b),
  media:n=>media.run(n),
  open:n=>media.open(n),
  typeText:v=>media.typeText(v),
  clickAt:p=>media.clickAt(p.x,p.y),
  searchFiles:q=>media.searchFiles(q),
  youtube:q=>shell.openExternal('https://www.youtube.com/results?search_query='+encodeURIComponent(q)),
  active:()=>watcher.activeTitle(),
  eye:v=>watcher.setEnabled(v),
  ignore:v=>win.setIgnoreMouseEvents(v,{forward:true}),
  focusable:()=>win.focus(),
  hide:()=>win.hide(),
  show:()=>win.showInactive(),
  openExternal:url=>shell.openExternal(url),
  quit:()=>app.quit()
};
app.whenReady().then(()=>{
  memory.init(path.join(app.getPath('userData'),'memory.json'));
  ai.init(__dirname,memory,watcher,media);
  const a=screen.getPrimaryDisplay().workArea;
  win=new BrowserWindow({...a,transparent:true,frame:false,alwaysOnTop:true,skipTaskbar:true,resizable:false,hasShadow:false,backgroundColor:'#00000000',
    webPreferences:{preload:path.join(__dirname,'preload.js'),backgroundThrottling:false}});
  win.setAlwaysOnTop(true,'screen-saver');
  win.setIgnoreMouseEvents(false); // Login panel must receive real mouse clicks.
  win.webContents.session.setPermissionRequestHandler((w,p,cb)=>cb(p==='media'));
  win.loadFile('index.html').then(()=>{if(pendingAuthUrl){win.webContents.send('rey-auth',pendingAuthUrl);pendingAuthUrl=null;}});
  ipcMain.handle('rey',(e,name,arg)=>Object.hasOwn(api,name)?api[name](arg):null);
  let auto=memory.load().autostart!==false;autostart(auto);
  const px=Buffer.alloc(16*16*4);for(let i=0;i<px.length;i+=4)px.set([255,210,0,255],i);
  tray=new Tray(nativeImage.createFromBitmap(px,{width:16,height:16}));
  tray.setToolTip('Rey Desktop');tray.on('click',show);
  tray.setContextMenu(Menu.buildFromTemplate([
    {label:'Munculkan Rey',click:show},
    {label:'Sembunyikan',click:()=>send('hide')},
    {label:'Auto-start Windows',type:'checkbox',checked:auto,click:i=>{autostart(i.checked);memory.save({autostart:i.checked});}},
    {label:'Keluar',click:()=>app.quit()}]));
  globalShortcut.register('CommandOrControl+Shift+Z',show);
  const terminal=readline.createInterface({input:process.stdin,output:process.stdout,terminal:true});
  terminal.setPrompt('Kamu > ');
  terminal.prompt();
  terminal.on('line',async line=>{
    const text=line.trim();
    if(!text){terminal.prompt();return;}
    const id=++terminalSeq;
    try{
      const result=await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>{terminalPending.delete(id);reject(new Error('Waktu eksekusi habis (60 detik)'));},60000);
        terminalPending.set(id,{resolve,reject,timer});
        if(win&&!win.isDestroyed())win.webContents.send('rey-terminal-command',{id,text});
        else {clearTimeout(timer);terminalPending.delete(id);reject(new Error('Aplikasi desktop belum siap'));}
      });
      console.log('Rey > '+(typeof result==='string'?result:JSON.stringify(result)));
    }catch(err){console.log('Rey > Gagal: '+err.message);}
    terminal.prompt();
  });
  ipcMain.on('rey-terminal-result',(e,{id,result,error})=>{const p=terminalPending.get(id);if(!p)return;terminalPending.delete(id);clearTimeout(p.timer);error?p.reject(new Error(error)):p.resolve(result);});
  const server=http.createServer(async(req,res)=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1');if(req.method!=='POST'||req.url!=='/command'){res.writeHead(404);return res.end(JSON.stringify({error:'Not found'}));}let body='';req.on('data',c=>{body+=c;if(body.length>8192){res.writeHead(413);res.end(JSON.stringify({error:'Perintah terlalu panjang'}));req.destroy();}});req.on('end',async()=>{try{const data=JSON.parse(body);if(typeof data.text!=='string'||!data.text.trim()||data.text.length>2000)throw new Error('Perintah kosong atau terlalu panjang');if(!win||win.isDestroyed())throw new Error('Aplikasi desktop belum berjalan');const id=++terminalSeq;const result=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{terminalPending.delete(id);reject(new Error('Waktu eksekusi habis (60 detik)'));},60000);terminalPending.set(id,{resolve,reject,timer});win.webContents.send('rey-terminal-command',{id,text:data.text.trim()});});res.end(JSON.stringify({ok:true,result}));}catch(err){res.writeHead(400);res.end(JSON.stringify({ok:false,error:err.message}));}});});server.listen(47831,'127.0.0.1');app.on('before-quit',()=>server.close());
});
app.on('second-instance',(event,argv)=>{const url=argv.find(x=>x.startsWith('rey://auth/callback'));if(url)authCallback(url);if(win)show();});
app.on('will-quit',()=>globalShortcut.unregisterAll());
