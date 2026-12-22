import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {VRMLoaderPlugin,VRMUtils} from '@pixiv/three-vrm';
import {createHandler} from './command-handler.js';
import {getAccount,loginGoogle,handleAuthCallback,restoreCloudMemory,syncTurn,logout} from './account.js';
const $=id=>document.getElementById(id),call=(n,a)=>window.rey.call(n,a),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pick=a=>a[Math.random()*a.length|0],night=()=>{const h=new Date().getHours();return h>=23||h<5;};

const gl=new THREE.WebGLRenderer({canvas:$('c'),alpha:true,antialias:true});
gl.setSize(innerWidth,innerHeight);gl.setPixelRatio(devicePixelRatio);
const scene=new THREE.Scene(),cam=new THREE.OrthographicCamera(0,innerWidth,innerHeight,0,-2000,2000);
cam.position.z=1000;
scene.add(new THREE.AmbientLight(0xffffff,1.2));const sun=new THREE.DirectionalLight(0xffffff,1.6);sun.position.set(1,2,3);scene.add(sun);
const root=new THREE.Group();scene.add(root);
const hitMat=new THREE.MeshBasicMaterial({visible:false});
const head=new THREE.Mesh(new THREE.SphereGeometry(.2),hitMat),body=new THREE.Mesh(new THREE.BoxGeometry(.5,1.2,.3),hitMat);
head.position.y=1.42;body.position.y=.65;root.add(head,body);
const home=()=>innerWidth-430;
let size=1,x=home(),running=false,hidden=false,vrm=null,fallback=null,models=[],index=0;

async function loadModel(){
  let next=null;
  if(models.length){
    try{
      const buf=await call('model',models[index]),loader=new GLTFLoader();
      loader.register(p=>new VRMLoaderPlugin(p));
      next=(await loader.parseAsync(new Uint8Array(buf).buffer,'')).userData.vrm;
      VRMUtils.rotateVRM0(next);next.scene.traverse(o=>o.frustumCulled=false);
    }catch(e){console.error(e);}
  }
  if(vrm){root.remove(vrm.scene);VRMUtils.deepDispose(vrm.scene);}
  if(fallback){root.remove(fallback.g);fallback=null;}
  vrm=next;
  if(vrm)root.add(vrm.scene);else fallback=makeFallback();
}
function makeFallback(){
  const g=new THREE.Group();
  const add=(geo,color,px,py,pz=0)=>{const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color}));m.position.set(px,py,pz);g.add(m);return m;};
  add(new THREE.ConeGeometry(.35,.9,24),0x16305c,0,.65);
  add(new THREE.SphereGeometry(.24),0x3a2430,0,1.43,-.06);add(new THREE.SphereGeometry(.21),0xffdccb,0,1.38,.03);
  const eyes=[-.07,.07].map(e=>add(new THREE.SphereGeometry(.025),0x0a0f1c,e,1.42,.23));
  const mouth=add(new THREE.SphereGeometry(.03),0x9c3b50,0,1.31,.23);
  const legs=[-.1,.1].map(e=>add(new THREE.CylinderGeometry(.045,.04,.35),0xffdccb,e,.18));
  const arms=[-.27,.27].map(e=>add(new THREE.CylinderGeometry(.04,.035,.5),0xffdccb,e,.82));
  root.add(g);return {g,eyes,mouth,legs,arms};
}

// ---- suara ----
const ac=new AudioContext(),an=ac.createAnalyser(),gain=ac.createGain(),wave=new Uint8Array(an.fftSize);
gain.connect(an);an.connect(ac.destination);
const prosody={dewasa:['-20Hz','-8%',.8],imut:['+20Hz','+5%',1.35],normal:['+0Hz','+0%',1]};
let voice='dewasa',source=null,speaking=false,ticket=0,fakeTalk=false,focusMode=false,bubbleT;
function stopTalk(){ticket++;try{source?.stop();}catch{}source=null;speechSynthesis.cancel();speaking=fakeTalk=false;}
async function say(text,emo='happy'){
  stopTalk();const my=ticket;
  feel(emo);speaking=true;
  $('bubble').textContent=text;$('bubble').hidden=false;clearTimeout(bubbleT);
  const [pitch,rate,fp]=prosody[voice];
  await play(text,pitch,rate,fp,my);
  if(my===ticket){speaking=false;bubbleT=setTimeout(()=>$('bubble').hidden=true,4000);}
}
async function play(text,pitch,rate,fp,my){
  try{
    const raw=await call('tts',{text,pitch,rate});
    const audio=await ac.decodeAudioData(new Uint8Array(raw).buffer);
    if(my!==ticket)return;
    await new Promise(done=>{source=ac.createBufferSource();source.buffer=audio;gain.gain.value=focusMode?.6:1;source.connect(gain);source.onended=done;source.start();});
  }catch{
    if(my!==ticket)return;
    await new Promise(done=>{const u=new SpeechSynthesisUtterance(text);u.lang='id-ID';u.pitch=fp;u.volume=focusMode?.6:1;u.onend=u.onerror=done;fakeTalk=true;speechSynthesis.speak(u);setTimeout(done,20000);});
    fakeTalk=false;
  }
}
function pop(){
  const o=ac.createOscillator(),g=ac.createGain();
  o.frequency.setValueAtTime(880,ac.currentTime);o.frequency.exponentialRampToValueAtTime(1320,ac.currentTime+.12);
  g.gain.setValueAtTime(.12,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+.25);
  o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+.25);
}

// ---- ekspresi & gerak ----
let emotion='neutral',emoUntil=0,waveUntil=0,tiltUntil=0,hopUntil=0,yawnUntil=0;
const now=()=>performance.now();
function feel(e,ms=3500){emotion=e;emoUntil=now()+ms;}
async function move(to){
  running=true;const from=x,t0=now(),dur=900;
  root.rotation.y=to>from?Math.PI/2:-Math.PI/2;feel('happy',1200);
  await new Promise(done=>{const step=()=>{const k=Math.min(1,(now()-t0)/dur);x=from+(to-from)*k;k<1?requestAnimationFrame(step):done();};step();});
  root.rotation.y=0;running=false;
}
const offscreen=()=>innerWidth+250;

// ---- sesi & perintah ----
let activeUntil=0,silent=false,muted=false,eyeOn=true,lastTalk=Date.now(),retryT;
const timers=[];
const activate=()=>{activeUntil=Date.now()+300000;silent=false;};
async function appear(msg='Aku di sini, sayang~'){
  await call('show');
  if(hidden){hidden=false;x=offscreen();await move(home());}
  waveUntil=now()+2000;activate();if(msg)say(msg);
}
async function hide(){await say('Oke sayang, aku sembunyi dulu ya');await move(offscreen());hidden=true;$('bubble').hidden=true;call('hide');}
let busy=false;
const r={call,say,hide,appear,
  async action(before,fn,after){
    if(busy)return;busy=true;
    try{
      if(hidden)await appear('');
      await say(before);await move(offscreen());
      let ok=true;try{await fn();}catch(e){console.error(e);ok=false;}
      await sleep(300);await move(home());waveUntil=now()+1800;
      await say(ok?after:'Maaf sayang, perintahnya gagal dijalankan.',ok?'happy':'sad');
    }finally{busy=false;}
  },
  setVoice(v){voice=v;call('save',{voice});say(`Sekarang aku pakai suara ${v} ya, sayang~`);},
  async swap(){
    if(models.length<2)return say('Taruh minimal dua file VRM di folder assets dulu ya, sayang.','sad');
    index=(index+1)%models.length;await loadModel();say('Gimana sayang, cocok nggak?');
  },
  scale(f){size=f?Math.min(2,Math.max(.5,size*f)):1;call('save',{size});say('Segini pas, sayang?');},
  silence(){stopTalk();silent=true;activeUntil=0;$('bubble').hidden=true;},
  reset(){x=home();say('Udah di pojok lagi, sayang~');},
  eye(v){eyeOn=v;call('eye',v);say(v?'Mataku udah kebuka, sayang~':'Oke, aku tutup mata dulu ya sayang.');},
  remind(msg,n,unit){
    const t={end:Date.now()+n*(unit==='jam'?3600000:60000)};timers.push(t);
    setTimeout(async()=>{timers.splice(timers.indexOf(t),1);if(hidden)await appear('');hopUntil=now()+2000;say(`Sayang, ${msg}!`,'surprised');},t.end-Date.now());
    say(`Oke sayang, ${n} ${unit} lagi aku ingetin ya~`);
  }
};
const command=createHandler(r);
async function handle(text,typed){
  const t=text.trim();if(!t)return;
  const wake=/\bu+y+\b/i.test(t),show=/^(muncul( lagi)?|sini)\W*$/i.test(t);
  if(!typed&&!wake&&!show&&Date.now()>activeUntil)return;
  clearTimeout(retryT);lastTalk=Date.now();
  const sleepy=night()&&Date.now()>activeUntil;
  if(wake)pop();
  activate();
  if(!t.replace(/\b(u+y+|rey)\b|\W/gi,'')){
    if(hidden)await appear('');
    waveUntil=now()+2000;
    return say(sleepy?'Eh iya sayang!':'Iya sayang? Kenapa nih?',sleepy?'surprised':'happy');
  }
  if(command(t))return;
  try{const a=await call('ask',{text:t});try{await syncTurn(t,a.text);}catch(syncError){console.error('Cloud sync:',syncError);$('accountStatus').textContent='Login aktif, tetapi sinkronisasi gagal. Periksa koneksi internet.';}await say(a.text,a.emotion);}
  catch(e){console.error(e);say('Maaf sayang, aku belum bisa mikir. Cek GEMINI_API_KEY dan internetnya ya.','sad');}
}
function confused(){
  tiltUntil=now()+6000;say('Hah, apa tuh sayang? Ulangin dong~','sad');
  retryT=setTimeout(()=>tiltUntil=0,6000);
}

// ---- mikrofon: deteksi suara lalu transkripsi Gemini ----
async function listen(){
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
  const mc=new AudioContext({sampleRate:16000}),p=mc.createScriptProcessor(2048,1,1);
  let pre=[],rec=null,quiet=0,loud=0,pending=false;
  p.onaudioprocess=e=>{
    if(muted||speaking||pending){rec=null;pre=[];return;}
    const s=e.inputBuffer.getChannelData(0).slice(),on=Math.sqrt(s.reduce((a,v)=>a+v*v,0)/s.length)>.02;
    if(!rec){pre=[...pre,s].slice(-4);if(on){rec=[...pre];quiet=0;loud=1;}return;}
    rec.push(s);on?(loud++,quiet=0):quiet++;
    if(quiet<7&&rec.length<80)return;
    const chunks=rec;rec=null;pre=[];
    if(loud<2)return;
    pending=true;
    call('transcribe',wav(chunks)).then(t=>{if(t)return handle(t);if(Date.now()<activeUntil&&loud>5)confused();})
      .catch(console.error).finally(()=>pending=false);
  };
  mc.createMediaStreamSource(stream).connect(p);p.connect(mc.destination);
}
function wav(chunks){
  const n=chunks.reduce((a,c)=>a+c.length,0),v=new DataView(new ArrayBuffer(44+n*2));
  const str=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  str(0,'RIFF');v.setUint32(4,36+n*2,true);str(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
  v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,n*2,true);
  let o=44;for(const c of chunks)for(const s of c){v.setInt16(o,Math.max(-1,Math.min(1,s))*32767,true);o+=2;}
  let b='';for(const byte of new Uint8Array(v.buffer))b+=String.fromCharCode(byte);
  return btoa(b);
}

// ---- mouse & sentuhan ----
const ray=new THREE.Raycaster(),mouse={x:0,y:0};let ignoring=true,drag=null,petAt=0,nearAt=0;
const hit=()=>{ray.setFromCamera(new THREE.Vector2(mouse.x/innerWidth*2-1,1-mouse.y/innerHeight*2),cam);return ray.intersectObjects([head,body])[0]?.object;};
function touch(part){
  if(now()-petAt<4000)return;petAt=now();
  if(part===head)say(pick(['Eh, jangan dielus terus dong sayang~','Hehe, aku jadi malu sayang.']),'relaxed');
  else say(pick(['Ih, kaget aku sayang!','Hehe, kenapa sayang?']),'surprised');
}
addEventListener('mousemove',e=>{
  mouse.x=e.clientX;mouse.y=e.clientY;
  if(drag){x=e.clientX-drag.dx;drag.moved+=Math.abs(e.movementX);}
  const part=hit(),over=!!drag||!!part||!!e.target.closest?.('.ui,#bubble,.account-panel,.account-card,.account-panel button');
  if(over===ignoring){ignoring=!over;call('ignore',ignoring);}
  if(part===head&&Math.abs(e.movementX)>8)touch(head);
  if(Math.abs(mouse.x-x)<280&&now()-nearAt>30000){nearAt=now();waveUntil=now()+1500;}
});
addEventListener('mousedown',e=>{const part=hit();if(part&&!e.target.closest('.ui'))drag={part,dx:e.clientX-x,moved:0};});
addEventListener('mouseup',()=>{if(drag&&drag.moved<6)touch(drag.part);drag=null;});

// ---- render ----
const clock=new THREE.Clock();let blinkAt=3;
function frame(){
  requestAnimationFrame(frame);
  const dt=clock.getDelta(),t=clock.elapsedTime,n=now();
  const bored=Date.now()-lastTalk>120000,sleepy=bored&&night();
  if(bored&&!night()&&n>yawnUntil+40000)yawnUntil=n+2500;
  const yawn=n<yawnUntil,run=running?Math.sin(t*16):0,waving=n<waveUntil;
  const px=300*size,bounce=running?Math.abs(run)*18:n<hopUntil?Math.abs(Math.sin(t*9))*40:Math.sin(t*2)*2;
  root.scale.setScalar(px/1.6);root.position.set(x,8+bounce,0);
  const lookX=sleepy?0:THREE.MathUtils.clamp((mouse.x-x)/900,-.6,.6);
  const lookY=sleepy?.4+Math.sin(t)*.08:THREE.MathUtils.clamp((mouse.y-(innerHeight-px))/1200,-.3,.3);
  if(t>blinkAt+.15)blinkAt=t+3+Math.random()*2;
  an.getByteTimeDomainData(wave);
  const mouth=fakeTalk?Math.abs(Math.sin(t*12))*.6:Math.min(1,Math.sqrt(wave.reduce((a,v)=>a+(v-128)**2,0)/wave.length)/30);
  if(vrm){
    const s=vrm.meta.metaVersion==='0'?-1:1;
    const set=(name,rx=0,ry=0,rz=0)=>vrm.humanoid.getNormalizedBoneNode(name)?.rotation.set(rx*s,ry,rz*s);
    set('spine',running?.25:Math.sin(t*2)*.02,0,Math.sin(t*.8)*.02);
    set('head',lookY,lookX,n<tiltUntil?.3:run*.12);
    set('leftUpperArm',run*.5,0,running?-.6:-1.25);
    set('rightUpperArm',-run*.5,0,waving?-.9:running?.6:1.25);
    set('rightLowerArm',0,0,waving?-.8+Math.sin(t*12)*.4:0);
    set('leftUpperLeg',-run*.8);set('rightUpperLeg',run*.8);
    set('leftLowerLeg',Math.max(0,run));set('rightLowerLeg',Math.max(0,-run));
    const ex=vrm.expressionManager,e=n<emoUntil?emotion:'neutral';
    for(const k of ['happy','surprised','sad','angry','relaxed'])ex?.setValue(k,k===e?.8:k==='relaxed'&&sleepy?.6:0);
    ex?.setValue('blink',sleepy?.7:t>blinkAt?1:0);
    ex?.setValue('aa',yawn?.9:mouth);ex?.setValue('oh',yawn?.5:mouth*.3);
    vrm.update(dt);
  }else if(fallback){
    fallback.g.rotation.set(running?.2:sleepy?.15:0,running?0:lookX,n<tiltUntil?.15:0);
    fallback.eyes.forEach(o=>o.scale.y=t>blinkAt||sleepy?.15:1);
    fallback.mouth.scale.y=.3+(yawn?2:mouth*1.8);
    fallback.legs.forEach((o,i)=>o.rotation.x=run*(i?.8:-.8));
    fallback.arms.forEach((o,i)=>o.rotation.z=i&&waving?2.3+Math.sin(t*12)*.3:(i?.3:-.3)*(running?3:1));
  }
  const b=$('bubble');b.style.left=Math.min(innerWidth-170,Math.max(170,x))+'px';
  b.style.bottom=Math.min(innerHeight-260,px+40)+'px';
  gl.render(scene,cam);
}

// ---- UI, proaktif, mulai ----
$('text').onkeydown=e=>{if(e.key==='Enter'){handle(e.target.value,true);e.target.value='';}};
$('text').onmousedown=()=>call('focusable');
$('mute').onclick=()=>{muted=!muted;$('mute').textContent=muted?'Unmute':'Mute';};
$('hide').onclick=hide;$('close').onclick=()=>call('quit');
window.rey.on(m=>m==='hide'?hide():appear());
setInterval(()=>{
  const left=Math.max(0,activeUntil-Date.now()),fmt=ms=>`${ms/60000|0}:${String(ms/1000%60|0).padStart(2,'0')}`;
  $('mic').textContent=muted?'Muted':silent?'Silent':left?`Aktif ${fmt(left)}`:'Standby "uy"';
  $('voice').textContent='Suara '+voice;$('eye').textContent=eyeOn?'Mata buka':'Mata tutup';
  $('timer').textContent=timers.length?'Timer '+fmt(Math.min(...timers.map(t=>t.end))-Date.now()):'';
},500);
setInterval(async()=>{
  focusMode=/visual studio code|cursor|mobile legends|roblox|steam|free fire/i.test(await call('active')||'');
  if(Date.now()-lastTalk<1800000||silent||hidden||focusMode||busy||speaking)return;
  lastTalk=Date.now();
  if(night())return say('Belum tidur sayang? Jangan begadang terus ya~','relaxed');
  try{const a=await call('ask',{proactive:true});say(a.text,a.emotion);}catch(e){console.error(e);}
},15000);

$('googleLogin').onclick=async()=>{try{await call('focusable');$('googleLogin').disabled=true;$('accountStatus').textContent='Membuka login Google...';await loginGoogle();}catch(e){$('accountStatus').textContent='Login gagal: '+e.message;$('googleLogin').disabled=false;}};
$('accountLogout').onclick=async()=>{try{await logout();await call('ignore',false);$('accountPanel').style.display='flex';$('accountLogout').hidden=true;$('googleLogin').hidden=false;$('accountStatus').textContent='Kamu keluar. Login lagi untuk sinkronisasi memori.';}catch(e){$('accountStatus').textContent=e.message;}};
async function signedIn(user){$('accountStatus').textContent='Login sebagai '+(user.email||'akun Google')+'. Memuat memori...';$('googleLogin').hidden=true;$('accountLogout').hidden=false;try{await restoreCloudMemory();$('accountStatus').textContent='Memori Rey tersinkron. Akun: '+(user.email||'Google');$('accountPanel').style.display='none';await call('ignore',true);}catch(e){console.error(e);$('accountStatus').textContent='Login berhasil, tetapi memori gagal dimuat: '+e.message;}}
window.rey.onAuth(async url=>{try{const user=await handleAuthCallback(url);await signedIn(user);}catch(e){$('accountStatus').textContent='Callback login gagal: '+e.message;$('googleLogin').disabled=false;}});
const existingUser=await getAccount();if(existingUser)await signedIn(existingUser);else $('accountPanel').style.display='flex';
const mem=await call('memory');voice=prosody[mem.voice]?mem.voice:'dewasa';size=mem.size||1;
models=await call('models');await loadModel();frame();
const h=new Date().getHours();
say(night()?'Udah larut nih sayang, jangan lupa tidur ya~':`Selamat ${h<11?'pagi':h<18?'siang':'malam'} sayang~`);
listen().catch(e=>{console.error(e);muted=true;$('mute').textContent='Mic gagal';});
