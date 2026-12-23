const {app,BrowserWindow,Tray,Menu,nativeImage,globalShortcut,ipcMain,screen,shell}=require('electron');
const fs=require('fs'),path=require('path'),http=require('http');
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

function loadLocalEnv(){
  const file=path.join(__dirname,'.env');
  if(!fs.existsSync(file))return;
  for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
    const m=line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if(!m||m[1] in process.env)continue;
    process.env[m[1]]=m[2].replace(/^(['"])(.*)\1$/,'$2');
  }
}
loadLocalEnv();

async function tts({text}){
  const key=process.env.ELEVENLABS_API_KEY;
  const voiceId=process.env.ELEVENLABS_VOICE_ID;
  if(!key||!voiceId)throw new Error('ElevenLabs belum diatur. Isi ELEVENLABS_API_KEY dan ELEVENLABS_VOICE_ID di file .env.');
  if(typeof text!=='string'||!text.trim()||text.length>5000)throw new Error('Teks suara kosong atau melebihi 5000 karakter.');
  const response=await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,{
    method:'POST',signal:AbortSignal.timeout(25000),
    headers:{'xi-api-key':key,'Content-Type':'application/json','Accept':'audio/mpeg'},
    body:JSON.stringify({
      text,
      model_id:'eleven_v3',
      language_code:'id',
      voice_settings:{stability:0.38,similarity_boost:0.78,style:0.65,use_speaker_boost:true}
    })
  });
  if(!response.ok){
    const detail=(await response.text()).slice(0,500);
    throw new Error(`ElevenLabs API ${response.status}: ${detail}`);
  }
  return Buffer.from(await response.arrayBuffer());
}
const assets=path.join(__dirname,'assets');
const api={
  tts,
  openExternal:url=>{
    const target=String(url||'');
    if(!/^https:\/\//i.test(target))throw new Error('Hanya tautan HTTPS yang boleh dibuka dari Rey.');
    return shell.openExternal(target);
  },
  models:()=>fs.readdirSync(assets).filter(f=>/\.vrm$/i.test(f)).sort(),
  model:n=>fs.readFileSync(path.join(assets,path.basename(n))),
  memory:()=>memory.load(),
  save:p=>memory.save(p),
  ask:o=>ai.ask(o),
  transcribe:b=>ai.transcribe(b),
  browserFocus:()=>media.browserFocus(),
  browserTab:()=>media.browserTab(),
  browserUrl:url=>media.browserUrl(url),
  browserSearch:q=>media.browserSearch(q),
  executePlan:steps=>media.executePlan(steps),
  openApp:name=>media.open(name),
  systemAction:name=>media.run(name),
  searchFiles:query=>media.searchFiles(query),
  readFile:()=>media.readFile(),
  active:()=>watcher.activeTitle(),
  eye:v=>watcher.setEnabled(v),
  ignore:v=>win.setIgnoreMouseEvents(v,{forward:true}),
  focusable:()=>win.focus(),
  hide:()=>win.hide(),
  show:()=>win.showInactive(),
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
  ipcMain.on('rey-terminal-result',(event,payload)=>{
    if(!payload||!Number.isInteger(payload.id))return;
    const pending=terminalPending.get(payload.id);
    if(!pending)return;
    clearTimeout(pending.timer);
    terminalPending.delete(payload.id);
    if(payload.error)pending.reject(new Error(String(payload.error)));
    else pending.resolve(payload.result??'Perintah selesai.');
  });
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
  const server=http.createServer(async(req,res)=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1');if(req.method!=='POST'||req.url!=='/command'){res.writeHead(404);return res.end(JSON.stringify({error:'Not found'}));}let body='';req.on('data',c=>{body+=c;if(body.length>8192){res.writeHead(413);res.end(JSON.stringify({error:'Perintah terlalu panjang'}));req.destroy();}});req.on('end',async()=>{try{const data=JSON.parse(body);if(typeof data.text!=='string'||!data.text.trim()||data.text.length>2000)throw new Error('Perintah kosong atau terlalu panjang');if(!win||win.isDestroyed())throw new Error('Aplikasi desktop belum berjalan');const id=++terminalSeq;const result=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{terminalPending.delete(id);reject(new Error('Rey tidak mengirim hasil dalam 55 detik'));},55000);terminalPending.set(id,{resolve,reject,timer});win.webContents.send('rey-terminal-command',{id,text:data.text.trim()});});res.end(JSON.stringify({ok:true,result}));}catch(err){res.writeHead(400);res.end(JSON.stringify({ok:false,error:err.message}));}});});server.listen(47831,'127.0.0.1');app.on('before-quit',()=>server.close());
});
app.on('second-instance',(event,argv)=>{const url=argv.find(x=>x.startsWith('rey://auth/callback'));if(url)authCallback(url);if(win)show();});
app.on('will-quit',()=>globalShortcut.unregisterAll());
