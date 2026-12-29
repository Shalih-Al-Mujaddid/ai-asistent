'use strict';

const {createSelfDevelopmentRunner}=require('./self-development-runner');

const noArgs={type:'object',properties:{},additionalProperties:false};
const proposalId={type:'object',properties:{id:{type:'string',minLength:1,maxLength:64,pattern:'^[a-zA-Z0-9][a-zA-Z0-9-]{0,63}$'}},required:['id'],additionalProperties:false};
const proposalFiles={
  type:'array',minItems:1,maxItems:20,
  items:{type:'object',properties:{
    path:{type:'string',minLength:1,maxLength:240},
    content:{type:'string',maxLength:262144}
  },required:['path','content'],additionalProperties:false}
};

function registerSelfDevelopmentCapabilities(registry,agent){
  if(!registry||typeof registry.register!=='function')throw new TypeError('Capability Registry tidak valid');
  if(!agent||typeof agent.stageProposal!=='function')throw new TypeError('Self-development agent tidak valid');
  const runner=createSelfDevelopmentRunner({agent});

  registry.register({
    id:'draft_feature_proposal',
    name:'Buat proposal fitur Rey',
    description:'Menyimpan rancangan perubahan kode sebagai proposal terpisah untuk ditinjau. Tidak mengubah atau menjalankan kode aplikasi.',
    parameters:{type:'object',properties:{
      summary:{type:'string',minLength:1,maxLength:4000},
      files:proposalFiles
    },required:['summary','files'],additionalProperties:false}
  },({summary,files})=>agent.stageProposal({summary,files}));

  registry.register({
    id:'list_feature_proposals',
    name:'Daftar proposal pengembangan Rey',
    description:'Melihat daftar rancangan fitur yang menunggu tinjauan.',
    parameters:noArgs
  },()=>agent.listProposals());

  registry.register({
    id:'read_feature_proposal',
    name:'Baca proposal pengembangan Rey',
    description:'Membaca isi rancangan kode tertentu tanpa menerapkannya.',
    parameters:proposalId
  },({id})=>agent.getProposal(id));

  registry.register({
    id:'check_feature_proposal',
    name:'Periksa sintaks proposal fitur Rey',
    description:'Memeriksa sintaks JavaScript dan format JSON proposal di proses Node.js terpisah. Kode proposal tidak dijalankan, tidak dipasang, dan tidak mengubah aplikasi.',
    parameters:proposalId
  },({id})=>runner.checkProposal(id));

  registry.register({
    id:'discard_feature_proposal',
    name:'Hapus proposal pengembangan Rey',
    description:'Menghapus satu proposal rancangan yang dipilih pengguna.',
    parameters:proposalId,
    requiresConfirmation:true
  },({id})=>agent.discardProposal(id));

  return true;
}

module.exports={registerSelfDevelopmentCapabilities};
