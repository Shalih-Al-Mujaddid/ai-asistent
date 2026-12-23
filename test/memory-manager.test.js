const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const memory=require('../memory-manager');

test('persists conversation history, facts, and document summaries',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rey-memory-'));
  const file=path.join(dir,'memory.json');
  try{
    memory.init(file);
    memory.add('oi','iya','Pengguna menyukai jawaban ringkas');
    memory.addDocument('catatan.txt','Isi dokumen tentang proyek.');
    const saved=memory.load();
    assert.equal(saved.history.at(-1).user,'oi');
    assert.equal(saved.facts.at(-1),'Pengguna menyukai jawaban ringkas');
    assert.equal(saved.documents.at(-1).summary,'Isi dokumen tentang proyek.');
    memory.init(file);
    assert.equal(memory.load().history.at(-1).rey,'iya');
    assert.equal(memory.load().documents.at(-1).name,'catatan.txt');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('recovers from malformed memory JSON and preserves a backup',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rey-memory-corrupt-'));
  const file=path.join(dir,'memory.json');
  try{
    fs.writeFileSync(file,'{invalid json','utf8');
    memory.init(file);
    assert.deepEqual(memory.load().history,[]);
    assert.ok(fs.readdirSync(dir).some(name=>name.startsWith('memory.json.corrupt-')&&name.endsWith('.bak')));
    assert.doesNotThrow(()=>JSON.parse(fs.readFileSync(file,'utf8')));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
