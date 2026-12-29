'use strict';

const API_BASE='https://api.groq.com/openai/v1';

function createGroqClient({apiKey,model='llama-3.3-70b-versatile',transcriptionModel='whisper-large-v3-turbo',fetchImpl=globalThis.fetch,timeoutMs=30000}={}){
  if(typeof fetchImpl!=='function')throw new TypeError('Fetch API tidak tersedia');
  async function request(url,options){
    const response=await fetchImpl(url,{...options,signal:AbortSignal.timeout(timeoutMs)});
    const raw=await response.text();
    let data={};
    try{data=raw?JSON.parse(raw):{};}catch{}
    if(!response.ok){
      const detail=data.error?.message||data.message||('HTTP '+response.status);
      throw new Error('Groq API: '+String(detail).slice(0,500));
    }
    return data;
  }
  return Object.freeze({
    async chat(messages,tools=[]){
      if(!apiKey)throw new Error('GROQ_API_KEY belum diatur');
      if(!Array.isArray(messages)||!messages.length)throw new TypeError('Pesan AI tidak valid');
      const payload={model,messages,temperature:0.4,max_completion_tokens:1200};
      if(model.startsWith('openai/gpt-oss-'))payload.reasoning_effort='low';
      if(Array.isArray(tools)&&tools.length){
        payload.tools=tools;
        payload.tool_choice='auto';
        payload.parallel_tool_calls=false;
      }
      const data=await request(API_BASE+'/chat/completions',{
        method:'POST',
        headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
        body:JSON.stringify(payload)
      });
      const choice=data.choices?.[0];
      if(!choice?.message)throw new Error('Groq tidak mengembalikan jawaban yang valid');
      return choice.message;
    },
    async transcribe(audioBase64){
      if(!apiKey)throw new Error('GROQ_API_KEY belum diatur');
      if(typeof audioBase64!=='string'||!audioBase64.trim())throw new TypeError('Data audio kosong');
      const bytes=Buffer.from(audioBase64,'base64');
      if(!bytes.length||bytes.length>24*1024*1024)throw new RangeError('Ukuran audio tidak valid atau melebihi batas aman');
      const form=new FormData();
      form.append('file',new Blob([bytes],{type:'audio/wav'}),'rey-speech.wav');
      form.append('model',transcriptionModel);
      form.append('response_format','json');
      form.append('temperature','0');
      const data=await request(API_BASE+'/audio/transcriptions',{
        method:'POST',
        headers:{Authorization:'Bearer '+apiKey},
        body:form
      });
      return typeof data.text==='string'?data.text.trim():'';
    }
  });
}

module.exports={createGroqClient};
