const fs=require('fs');
let file,data={voice:'dewasa',history:[],facts:[],documents:[]};
const write=()=>fs.writeFileSync(file,JSON.stringify(data,null,2));
module.exports={
  init(f){file=f;try{data={...data,...JSON.parse(fs.readFileSync(f,'utf8'))};if(!Array.isArray(data.documents))data.documents=[];}catch{}},
  load:()=>data,
  save(p){Object.assign(data,p);write();},
  addDocument(name,summary){
    if(typeof name!=='string'||typeof summary!=='string'||!summary.trim())return;
    data.documents=[...(data.documents||[]).filter(d=>d.name!==name),{name:name.slice(0,180),summary:summary.trim().slice(0,6000),updatedAt:new Date().toISOString()}].slice(-10);
    write();
  },
  add(user,rey,fact){
    data.history=[...data.history,{user,rey}].slice(-20);
    if(fact&&!data.facts.includes(fact))data.facts=[...data.facts,fact].slice(-50);
    write();
  }
};
