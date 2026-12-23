const fs=require('fs'),path=require('path');
let file,data={voice:'dewasa',history:[],facts:[],documents:[]};
function normalize(value){
  const v=value&&typeof value==='object'?value:{};
  return {
    ...v,
    voice:['dewasa','imut','normal'].includes(v.voice)?v.voice:'dewasa',
    history:Array.isArray(v.history)?v.history.filter(x=>x&&typeof x.user==='string'&&typeof x.rey==='string').slice(-40):[],
    facts:Array.isArray(v.facts)?v.facts.filter(x=>typeof x==='string').slice(-50):[],
    documents:Array.isArray(v.documents)?v.documents.filter(x=>x&&typeof x.name==='string'&&typeof x.summary==='string').slice(-10):[],
    reminders:Array.isArray(v.reminders)?v.reminders.filter(x=>x&&typeof x.id==='string'&&typeof x.message==='string'&&Number.isFinite(x.end)&&x.end<=Date.now()+20*24*60*60*1000).slice(-50):[]
  };
}
function write(){
  if(!file)return;
  const dir=path.dirname(file),tmp=file+'.tmp';
  fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(tmp,JSON.stringify(data,null,2),'utf8');
  fs.renameSync(tmp,file);
}
module.exports={
  init(f){
    file=f;
    try{data=normalize(JSON.parse(fs.readFileSync(f,'utf8')));}
    catch(e){
      data=normalize({voice:'dewasa',history:[],facts:[],documents:[],reminders:[]});
      if(e.code!=='ENOENT')try{fs.copyFileSync(f,f+'.corrupt-'+Date.now()+'.bak');}catch{}
      try{write();}catch(err){console.error('Gagal menyiapkan memori Rey:',err);}
    }
  },
  load:()=>data,
  save(p){
    if(!p||typeof p!=='object'||Array.isArray(p))return;
    data=normalize({...data,...p});
    write();
  },
  addDocument(name,summary){
    if(typeof name!=='string'||typeof summary!=='string'||!summary.trim())return;
    data.documents=[...data.documents.filter(d=>d.name!==name),{name:name.slice(0,180),summary:summary.trim().slice(0,6000),updatedAt:new Date().toISOString()}].slice(-10);
    write();
  },
  add(user,rey,fact){
    if(typeof user!=='string'||typeof rey!=='string')return;
    data.history=[...data.history,{user:user.slice(0,4000),rey:rey.slice(0,6000),at:new Date().toISOString()}].slice(-40);
    if(typeof fact==='string'&&fact.trim()&&!data.facts.includes(fact.trim()))data.facts=[...data.facts,fact.trim().slice(0,1000)].slice(-50);
    write();
  }
};