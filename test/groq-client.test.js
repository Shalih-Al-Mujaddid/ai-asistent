const test=require('node:test');
const assert=require('node:assert/strict');
const {createGroqClient}=require('../groq-client');

function response(body,status=200){
  return {ok:status>=200&&status<300,status,text:async()=>JSON.stringify(body)};
}

test('sends chat completions to Groq with allowlisted local tools',async()=>{
  let captured;
  const client=createGroqClient({apiKey:'test-key',model:'test-model',fetchImpl:async(url,options)=>{
    captured={url,options};
    return response({choices:[{message:{role:'assistant',content:'Halo'}}]});
  }});
  const message=await client.chat([{role:'user',content:'Halo'}],[{type:'function',function:{name:'open_app'}}]);
  assert.equal(message.content,'Halo');
  assert.equal(captured.url,'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(captured.options.headers.Authorization,'Bearer test-key');
  const body=JSON.parse(captured.options.body);
  assert.equal(body.model,'test-model');
  assert.equal(body.max_completion_tokens,1200);
  assert.equal(body.tools[0].function.name,'open_app');
  assert.equal(body.parallel_tool_calls,false);
});

test('returns transcription text from Groq Whisper',async()=>{
  let captured;
  const client=createGroqClient({apiKey:'test-key',fetchImpl:async(url,options)=>{
    captured={url,options};
    return response({text:'Buka YouTube'});
  }});
  assert.equal(await client.transcribe(Buffer.from('wav-data').toString('base64')),'Buka YouTube');
  assert.equal(captured.url,'https://api.groq.com/openai/v1/audio/transcriptions');
  assert.equal(captured.options.headers.Authorization,'Bearer test-key');
  assert.ok(captured.options.body instanceof FormData);
  assert.equal(captured.options.body.get('language'),null);
});

test('rejects missing keys and empty audio before network calls',async()=>{
  const noKey=createGroqClient({fetchImpl:async()=>{throw new Error('must not call');}});
  await assert.rejects(noKey.chat([{role:'user',content:'x'}]),/GROQ_API_KEY/);
  const keyed=createGroqClient({apiKey:'test-key',fetchImpl:async()=>{throw new Error('must not call');}});
  await assert.rejects(keyed.transcribe(''),/Data audio kosong/);
});

test('surfaces provider errors without leaking request credentials',async()=>{
  const client=createGroqClient({apiKey:'secret',fetchImpl:async()=>response({error:{message:'model unavailable'}},400)});
  await assert.rejects(client.chat([{role:'user',content:'x'}]),/model unavailable/);
});
