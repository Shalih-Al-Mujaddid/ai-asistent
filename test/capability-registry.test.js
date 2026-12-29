const test=require('node:test');
const assert=require('node:assert/strict');
const {createCapabilityRegistry}=require('../capability-registry');

test('registers and lists capabilities without exposing handlers',()=>{
  const registry=createCapabilityRegistry();
  registry.register({id:'sample_action',name:'Sample',parameters:{type:'object',properties:{},additionalProperties:false}},()=>true);
  const listed=registry.list();
  assert.equal(listed.length,1);
  assert.equal(listed[0].id,'sample_action');
  assert.equal('handler' in listed[0],false);
});

test('rejects duplicate identifiers and unknown capabilities',async()=>{
  const registry=createCapabilityRegistry();
  registry.register({id:'sample_action'},()=>true);
  assert.throws(()=>registry.register({id:'sample_action'},()=>true),/sudah terdaftar/);
  await assert.rejects(registry.execute('missing_action',{}),/tidak ditemukan/);
});

test('validates required parameters, types, limits and unknown keys',async()=>{
  const registry=createCapabilityRegistry();
  registry.register({id:'search_action',parameters:{type:'object',properties:{query:{type:'string',maxLength:5}},required:['query'],additionalProperties:false}},({query})=>query);
  await assert.rejects(registry.execute('search_action',{}),/wajib/);
  await assert.rejects(registry.execute('search_action',{query:123}),/teks/);
  await assert.rejects(registry.execute('search_action',{query:'terlalu panjang'}),/terlalu panjang/);
  await assert.rejects(registry.execute('search_action',{query:'oke',extra:true}),/tidak dikenal/);
  assert.equal(await registry.execute('search_action',{query:'oke'}),'oke');
});

test('requires explicit confirmation for sensitive capabilities',async()=>{
  const registry=createCapabilityRegistry();
  let called=false;
  registry.register({id:'sensitive_action',requiresConfirmation:true},()=>{called=true;return 'done';});
  await assert.rejects(registry.execute('sensitive_action',{}),error=>error.code==='CONFIRMATION_REQUIRED');
  assert.equal(called,false);
  assert.equal(await registry.execute('sensitive_action',{}, {confirmed:true}),'done');
  assert.equal(called,true);
});

test('rejects invalid capability identifiers and non-function handlers',()=>{
  const registry=createCapabilityRegistry();
  assert.throws(()=>registry.register({id:'Bad ID'},()=>true),/ID kemampuan/);
  assert.throws(()=>registry.register({id:'valid_action'},null),/fungsi/);
});


test('registers and unregisters only explicitly dynamic capabilities', async () => {
  const registry = createCapabilityRegistry();
  registry.register({ id: 'trusted_action' }, () => 'trusted');
  registry.registerDynamic({ id: 'custom_macro', name: 'Macro', parameters: { type: 'object', properties: { value: { type: 'integer' } }, additionalProperties: false } }, (args, context) => ({ args, confirmed: context.confirmed }));
  assert.equal(registry.has('custom_macro'), true);
  assert.deepEqual(await registry.execute('custom_macro', { value: 1 }, { confirmed: true }), {
    args: { value: 1 }, confirmed: true
  });
  assert.equal(registry.unregisterDynamic('trusted_action'), false);
  assert.equal(registry.unregisterDynamic('custom_macro'), true);
  assert.equal(registry.has('custom_macro'), false);
  assert.throws(() => registry.registerDynamic({ id: 'not_custom' }, () => true), /custom_/);
});
