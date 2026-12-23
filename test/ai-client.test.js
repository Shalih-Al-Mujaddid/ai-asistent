const test=require('node:test');
const assert=require('node:assert/strict');
const ai=require('../ai-client');

test('exports the document summarization workflow',()=>{
  assert.equal(typeof ai.summarizeDocument,'function');
});

test('rejects an invalid document before calling the AI service',async()=>{
  await assert.rejects(ai.summarizeDocument(null),/Dokumen tidak valid/);
});
