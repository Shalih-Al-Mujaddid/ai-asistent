const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','command-handler.js'),'utf8').replace('export function createHandler','function createHandler');
const {createHandler}=new Function(source+'\\nreturn {createHandler};')();

function setup(){
  const calls=[];
  const runtime={
    calls,
    call:async(name,arg)=>{calls.push({name,arg});return name==='runAction'&&arg==='screenshot'?'C:\\Pictures\\rey.png':true;},
    action:async(before,fn,after)=>{await fn();return after;},
    setVoice(){},swap(){},scale(){},silence(){},hide(){},appear(){},reset(){},eye(){},remind(){}
  };
  return {command:createHandler(runtime),calls};
}

test('opens YouTube with informal Indonesian and typo',async()=>{
  const {command,calls}=setup();
  await command('oi bukain youtub');
  assert.deepEqual(calls,[{name:'browserUrl',arg:'https://www.youtube.com'}]);
});

test('opens a local Windows app without AI',async()=>{
  const {command,calls}=setup();
  await command('buka kalkulator');
  assert.deepEqual(calls,[{name:'openApp',arg:'calculator'}]);
});

test('controls system volume locally',async()=>{
  const {command,calls}=setup();
  await command('naikkan volume');
  assert.deepEqual(calls,[{name:'runAction',arg:'up'}]);
});

test('searches files locally rather than on the web',async()=>{
  const {command,calls}=setup();
  await command('cari file invoice 2026');
  assert.deepEqual(calls,[{name:'searchFiles',arg:'invoice 2026'}]);
});

test('takes a screenshot using the allowlisted action',async()=>{
  const {command,calls}=setup();
  const result=await command('ambil screenshot');
  assert.deepEqual(calls,[{name:'runAction',arg:'screenshot'}]);
  assert.match(result,/Screenshot sudah disimpan/);
});

test('searches a song on YouTube with an encoded query',async()=>{
  const {command,calls}=setup();
  await command('cari multo di youtube');
  assert.equal(calls[0].name,'browserUrl');
  assert.match(calls[0].arg,/youtube\.com\/results\?search_query=multo/);
});

test('returns false for an unrecognized command',()=>{
  const {command,calls}=setup();
  assert.equal(command('ceritakan sesuatu yang belum didukung'),false);
  assert.deepEqual(calls,[]);
});
