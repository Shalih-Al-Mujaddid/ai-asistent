const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const ai=require('../ai-client');
const {createCapabilityRegistry}=require('../capability-registry');
const {createSelfDevelopmentAgent}=require('../self-development-agent');
const {registerSelfDevelopmentCapabilities}=require('../self-development-capabilities');

function makeEnv(values){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rey-ai-test-'));
  fs.writeFileSync(path.join(dir,'.env'),values);
  return dir;
}
function mockResponse(body){
  return {ok:true,status:200,text:async()=>JSON.stringify(body)};
}
function makeMemory(){
  const memory={items:[],load:()=>({history:[],facts:[],documents:[]}),add:(user,reply)=>memory.items.push({user,reply}),addDocument:()=>{}};
  return memory;
}

test('exports the document summarization workflow',()=>{
  assert.equal(typeof ai.summarizeDocument,'function');
});

test('rejects an invalid document before calling the AI service',async()=>{
  await assert.rejects(ai.summarizeDocument(null),/Dokumen tidak valid/);
});

test('uses Groq as the configured primary conversation model',async()=>{
  const dir=makeEnv('GROQ_API_KEY=test-key\nAI_PROVIDER=groq\nGROQ_MODEL=openai/gpt-oss-20b\n');
  const originalFetch=global.fetch;
  let request;
  global.fetch=async(url,options)=>{
    request={url:String(url),options};
    return mockResponse({choices:[{message:{role:'assistant',content:'[happy] Halo, oi!'}}]});
  };
  const memory=makeMemory();
  try{
    ai.init(dir,memory,null,null,{list:()=>[]});
    const result=await ai.ask({text:'oi'});
    assert.equal(request.url,'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(request.options.headers.Authorization,'Bearer test-key');
    assert.equal(JSON.parse(request.options.body).model,'openai/gpt-oss-20b');
    assert.equal(result.text,'Halo, oi!');
    assert.equal(result.emotion,'happy');
    assert.equal(memory.items[0].user,'oi');
  }finally{
    global.fetch=originalFetch;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('lets Groq call only registered local capabilities and returns the tool result to the model',async()=>{
  const dir=makeEnv('GROQ_API_KEY=test-key\nAI_PROVIDER=groq\n');
  const originalFetch=global.fetch;
  let requests=0,executions=0;
  global.fetch=async(url,options)=>{
    requests++;
    const body=JSON.parse(options.body);
    if(requests===1){
      assert.ok(body.tools.some(tool=>tool.function.name==='open_app'));
      return mockResponse({choices:[{message:{role:'assistant',content:null,tool_calls:[{
        id:'call-open-app',type:'function',function:{name:'open_app',arguments:'{"app":"notepad"}'}
      }]}}]});
    }
    const messages=body.messages;
    assert.ok(messages.some(message=>message.role==='tool'&&message.tool_call_id==='call-open-app'));
    return mockResponse({choices:[{message:{role:'assistant',content:'[happy] Notepad sudah kubuka.'}}]});
  };
  const registry={
    list:()=>[{id:'open_app',name:'Buka aplikasi',description:'Buka aplikasi aman',parameters:{type:'object',properties:{app:{type:'string',enum:['notepad']}},required:['app'],additionalProperties:false}}],
    has:id=>id==='open_app',
    get:()=>null,
    execute:async(id,args)=>{assert.equal(id,'open_app');assert.equal(args.app,'notepad');executions++;return 'started';}
  };
  try{
    ai.init(dir,makeMemory(),null,null,registry);
    const result=await ai.ask({text:'tolong buka notepad'});
    assert.equal(executions,1);
    assert.equal(requests,2);
    assert.match(result.text,/Notepad sudah kubuka/);
  }finally{
    global.fetch=originalFetch;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('requires spoken confirmation before a sensitive capability runs',async()=>{
  const dir=makeEnv('GROQ_API_KEY=test-key\nAI_PROVIDER=groq\n');
  const originalFetch=global.fetch;
  let requests=0,confirmed=false;
  global.fetch=async()=>{
    requests++;
    return mockResponse({choices:[{message:{role:'assistant',content:null,tool_calls:[{
      id:'call-sensitive',type:'function',function:{name:'sensitive_action',arguments:'{}'}
    }]}}]});
  };
  const registry={
    list:()=>[{id:'sensitive_action',name:'aksi sensitif',description:'aksi yang perlu izin',parameters:{type:'object',properties:{},additionalProperties:false}}],
    has:id=>id==='sensitive_action',
    get:()=>({name:'aksi sensitif'}),
    execute:async(id,args,options={})=>{
      if(options.confirmed!==true){const error=new Error('perlu persetujuan');error.code='CONFIRMATION_REQUIRED';throw error;}
      confirmed=true;return true;
    }
  };
  const memory=makeMemory();
  try{
    ai.init(dir,memory,null,null,registry);
    const ask=await ai.ask({text:'jalankan aksi sensitif'});
    assert.match(ask.text,/ucapkan "ya"/);
    assert.equal(confirmed,false);
    const yes=await ai.ask({text:'iya, lanjutkan'});
    assert.match(yes.text,/sudah dijalankan/);
    assert.equal(confirmed,true);
    assert.equal(requests,1);
  }finally{
    global.fetch=originalFetch;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('sends recent conversation history as separate user and assistant messages',async()=>{
  const dir=makeEnv('GROQ_API_KEY=test-key\nAI_PROVIDER=groq\n');
  const originalFetch=global.fetch;
  let sentMessages;
  global.fetch=async(url,options)=>{
    sentMessages=JSON.parse(options.body).messages;
    return mockResponse({choices:[{message:{role:'assistant',content:'[neutral] Kita lanjut.'}}]});
  };
  const memory=makeMemory();
  memory.load=()=>({history:[{user:'Aku sedang membuat Rey',rey:'Aku bantu mengembangkan Rey.'}],facts:[],documents:[]});
  try{
    ai.init(dir,memory,null,null,{list:()=>[]});
    await ai.ask({text:'lanjutkan'});
    assert.ok(sentMessages.some(m=>m.role==='user'&&m.content==='Aku sedang membuat Rey'));
    assert.ok(sentMessages.some(m=>m.role==='assistant'&&m.content==='Aku bantu mengembangkan Rey.'));
    assert.equal(sentMessages.at(-1).content,'lanjutkan');
  }finally{
    global.fetch=originalFetch;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('limits oversized capability results before returning them to Groq',async()=>{
  const dir=makeEnv('GROQ_API_KEY=test-key\nAI_PROVIDER=groq\n');
  const originalFetch=global.fetch;
  let requests=0;
  global.fetch=async(url,options)=>{
    requests++;
    const body=JSON.parse(options.body);
    if(requests===1)return mockResponse({choices:[{message:{role:'assistant',content:null,tool_calls:[{
      id:'call-large',type:'function',function:{name:'large_result',arguments:'{}'}
    }]}}]});
    const toolMessage=body.messages.find(message=>message.role==='tool');
    assert.ok(toolMessage);
    const payload=JSON.parse(toolMessage.content);
    assert.match(payload.result,/Hasil terlalu besar/);
    return mockResponse({choices:[{message:{role:'assistant',content:'[neutral] Hasilnya terlalu besar untuk ditampilkan utuh.'}}]});
  };
  const registry={
    list:()=>[{id:'large_result',name:'Hasil besar',description:'Menghasilkan data besar',parameters:{type:'object',properties:{},additionalProperties:false}}],
    has:id=>id==='large_result',
    get:()=>null,
    execute:async()=>('x'.repeat(15000))
  };
  try{
    ai.init(dir,makeMemory(),null,null,registry);
    const result=await ai.ask({text:'ambil data'});
    assert.match(result.text,/Hasilnya terlalu besar/);
    assert.equal(requests,2);
  }finally{
    global.fetch=originalFetch;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});


test('routes a feature-building request through Groq, stages it and runs safe syntax checks',async t=>{
  const dir=makeEnv('GROQ_API_KEY=test-key\nAI_PROVIDER=groq\n');
  const workspace=fs.mkdtempSync(path.join(os.tmpdir(),'rey-ai-self-dev-'));
  t.after(()=>{fs.rmSync(dir,{recursive:true,force:true});fs.rmSync(workspace,{recursive:true,force:true});});
  const originalFetch=global.fetch;
  const registry=createCapabilityRegistry();
  const agent=createSelfDevelopmentAgent({workspaceDir:workspace});
  registerSelfDevelopmentCapabilities(registry,agent,{
    installRoot:path.join(workspace,'installed-features'),
    backupRoot:path.join(workspace,'install-backups')
  });
  let requests=0;
  global.fetch=async(url,options)=>{
    requests++;
    const body=JSON.parse(options.body);
    if(requests===1){
      const prompt=body.messages[0].content;
      assert.match(prompt,/PENGEMBANGAN DIRI REY/);
      assert.match(prompt,/check_feature_proposal/);
      assert.ok(body.tools.some(tool=>tool.function.name==='draft_feature_proposal'));
      return mockResponse({choices:[{message:{role:'assistant',content:null,tool_calls:[{
        id:'call-draft-proposal',type:'function',function:{name:'draft_feature_proposal',arguments:JSON.stringify({
          summary:'Add a simple calculator capability',
          files:[{path:'features/calculator.js',content:'module.exports = (a, b) => a + b;\n'}]
        })}
      }]}}]});
    }
    if(requests===2){
      const proposal=agent.listProposals()[0];
      assert.ok(proposal);
      assert.ok(body.messages.some(message=>message.role==='tool'&&message.tool_call_id==='call-draft-proposal'));
      assert.ok(body.tools.some(tool=>tool.function.name==='check_feature_proposal'));
      return mockResponse({choices:[{message:{role:'assistant',content:null,tool_calls:[{
        id:'call-check-proposal',type:'function',function:{name:'check_feature_proposal',arguments:JSON.stringify({id:proposal.id})}
      }]}}]});
    }
    const checkMessage=body.messages.find(message=>message.role==='tool'&&message.tool_call_id==='call-check-proposal');
    assert.ok(checkMessage);
    assert.match(checkMessage.content,/"status":"passed"/);
    return mockResponse({choices:[{message:{role:'assistant',content:'[happy] Proposal kalkulator sudah kusimpan dan pemeriksaan sintaks lulus. Belum dipasang ke aplikasi.'}}]});
  };
  try{
    ai.init(dir,makeMemory(),null,null,registry);
    const result=await ai.ask({text:'Buatkan fitur kalkulator sederhana untuk Rey'});
    assert.equal(requests,3);
    assert.match(result.text,/pemeriksaan sintaks lulus/i);
    const proposals=agent.listProposals();
    assert.equal(proposals.length,1);
    assert.equal(proposals[0].status,'awaiting_review');
    assert.equal(fs.readFileSync(path.join(workspace,'proposals',proposals[0].id,'features','calculator.js'),'utf8'),'module.exports = (a, b) => a + b;\n');
  }finally{
    global.fetch=originalFetch;
  }
});
