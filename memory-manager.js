const fs=require('fs');
let file,data={voice:'dewasa',history:[],facts:[]};
const write=()=>fs.writeFileSync(file,JSON.stringify(data,null,2));
module.exports={
  init(f){file=f;try{data={...data,...JSON.parse(fs.readFileSync(f,'utf8'))};}catch{}},
  load:()=>data,
  save(p){Object.assign(data,p);write();},
  add(user,rey,fact){
    data.history=[...data.history,{user,rey}].slice(-20);
    if(fact&&!data.facts.includes(fact))data.facts=[...data.facts,fact].slice(-50);
    write();
  }
};
