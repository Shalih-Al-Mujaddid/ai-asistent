const test=require('node:test');
const assert=require('node:assert/strict');
const ai=require('../ai-client');

test('exports the document summarization workflow',()=>{
  assert.equal(typeof ai.summarizeDocument,'function');
});

test('rejects an invalid document before calling the AI service',async()=>{
  await assert.rejects(ai.summarizeDocument(null),/Dokumen tidak valid/);
});


test('uses Groq chat completions when GROQ_API_KEY is configured',async()=>{
  const fs=require('node:fs');
  const os=require('node:os');
  const path=require('node:path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rey-groq-test-'));
  fs.writeFileSync(path.join(dir,'.env'),'GROQ_API_KEY=test-groq-key\\nAI_PROVIDER=groq\\nGROQ_MODEL=openai/gpt-oss-20b\\n');
  const originalFetch=global.fetch;
  let request;
  global.fetch=async(url,options)=>{
    request={url:String(url),options};
    return {ok:true,status:200,json:async()=>({choices:[{message:{content:'[happy] Halo, oi!'}}]})};
  };
  const memory={
    load:()=>({history:[],facts:[],documents:[]}),
    add:(user,reply)=>{memory.last={user,reply};},
    addDocument:()=>{}
  };
  try{
    ai.init(dir,memory,null,null);
    const result=await ai.ask({text:'oi'});
    assert.equal(request.url,'https://api.groq.com/openai/v1/chat/completions');
    assert.equal(request.options.headers.Authorization,'Bearer test-groq-key');
    assert.equal(JSON.parse(request.options.body).model,'openai/gpt-oss-20b');
    assert.equal(result.text,'Halo, oi!');
    assert.equal(result.emotion,'happy');
    assert.equal(memory.last.user,'oi');
  }finally{
    global.fetch=originalFetch;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('uses Groq Whisper endpoint for audio transcription',async()=>{
  const fs=require('node:fs');
  const os=require('node:os');
  const path=require('node:path');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rey-groq-stt-test-'));
  fs.writeFileSync(path.join(dir,'.env'),'GROQ_API_KEY=test-groq-key\\nAI_PROVIDER=groq\\n');
  const originalFetch=global.fetch;
  let request;
  global.fetch=async(url,options)=>{
    request={url:String(url),options};
    return {ok:true,status:200,json:async()=>({text:'oi Rey'})};
  };
  try{
    ai.init(dir,{load:()=>({history:[],facts:[],documents:[]}),add:()=>{},addDocument:()=>{}},null,null);
    const transcript=await ai.transcribe(Buffer.from('audio-test').toString('base64'));
    assert.equal(request.url,'https://api.groq.com/openai/v1/audio/transcriptions');
    assert.equal(request.options.headers.Authorization,'Bearer test-groq-key');
    assert.equal(transcript,'oi Rey');
    assert.ok(request.options.body instanceof FormData);
  }finally{
    global.fetch=originalFetch;
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
