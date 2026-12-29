'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createCapabilityRegistry}=require('../capability-registry');
const {createSelfDevelopmentAgent}=require('../self-development-agent');
const {registerSelfDevelopmentCapabilities}=require('../self-development-capabilities');

function registerCapabilities(registry,agent,root){
  registerSelfDevelopmentCapabilities(registry,agent,{
    installRoot:path.join(root,'installed-features'),
    backupRoot:path.join(root,'install-backups')
  });
}

test('registers safe proposal tools and stores generated files outside application source',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rey-self-dev-tools-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const registry=createCapabilityRegistry();
  const agent=createSelfDevelopmentAgent({workspaceDir:root});
  registerCapabilities(registry,agent,root);

  const result=await registry.execute('draft_feature_proposal',{
    summary:'Add a sample tool',
    files:[{path:'src/sample.js',content:'module.exports = true;\n'}]
  });
  assert.equal(result.status,'awaiting_review');
  assert.equal(fs.existsSync(path.join(root,'proposals',result.id,'src','sample.js')),true);
  assert.equal(fs.existsSync(path.join(root,'src','sample.js')),false);
  assert.deepEqual(registry.list().map(item=>item.id),[
    'draft_feature_proposal','list_feature_proposals','read_feature_proposal','check_feature_proposal','install_feature_proposal','rollback_feature_install','discard_feature_proposal'
  ]);
});

test('allows reading and listing proposals but requires confirmation to discard',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rey-self-dev-review-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const registry=createCapabilityRegistry();
  const agent=createSelfDevelopmentAgent({workspaceDir:root});
  registerCapabilities(registry,agent,root);
  const proposal=await registry.execute('draft_feature_proposal',{
    summary:'A proposal',
    files:[{path:'feature.js',content:'const safe = true;\n'}]
  });
  assert.equal((await registry.execute('list_feature_proposals',{})).length,1);
  assert.equal((await registry.execute('read_feature_proposal',{id:proposal.id})).files[0].content,'const safe = true;\n');
  await assert.rejects(registry.execute('discard_feature_proposal',{id:proposal.id}),error=>error.code==='CONFIRMATION_REQUIRED');
  assert.notEqual(agent.getProposal(proposal.id),null);
  assert.equal(await registry.execute('discard_feature_proposal',{id:proposal.id},{confirmed:true}),true);
  assert.equal(agent.getProposal(proposal.id),null);
});

test('rejects invalid proposal payloads before writing files',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rey-self-dev-invalid-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const registry=createCapabilityRegistry();
  const agent=createSelfDevelopmentAgent({workspaceDir:root});
  registerCapabilities(registry,agent,root);
  await assert.rejects(registry.execute('draft_feature_proposal',{summary:'Bad',files:[{path:'../escape.js',content:'x'}]}));
  await assert.rejects(registry.execute('draft_feature_proposal',{summary:'Bad',files:[{path:'a.js',content:'x',extra:true}]}),/tidak dikenal/);
  assert.deepEqual(agent.listProposals(),[]);
});


test('checks proposal JavaScript and JSON syntax without executing or installing code',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rey-self-dev-check-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const registry=createCapabilityRegistry();
  const agent=createSelfDevelopmentAgent({workspaceDir:root});
  registerCapabilities(registry,agent,root);
  const proposal=await registry.execute('draft_feature_proposal',{
    summary:'A syntax-checkable proposal',
    files:[
      {path:'src/good.js',content:'module.exports = (value) => value + 1;\n'},
      {path:'config/settings.json',content:'{"enabled":true}\n'},
      {path:'README.md',content:'# Proposal\n'}
    ]
  });
  const result=await registry.execute('check_feature_proposal',{id:proposal.id});
  assert.equal(result.status,'passed');
  assert.equal(result.executedCode,false);
  assert.equal(result.installed,false);
  assert.deepEqual(result.results.map(item=>item.status),['passed','passed','skipped']);
  assert.equal(agent.getProposal(proposal.id).status,'awaiting_review');
  assert.equal(fs.existsSync(path.join(root,'src','good.js')),false);
});

test('reports invalid JavaScript and JSON proposal files without running them',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rey-self-dev-check-fail-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const registry=createCapabilityRegistry();
  const agent=createSelfDevelopmentAgent({workspaceDir:root});
  registerCapabilities(registry,agent,root);
  const proposal=await registry.execute('draft_feature_proposal',{
    summary:'An invalid proposal',
    files:[
      {path:'broken.js',content:'function ( {'},
      {path:'broken.json',content:'{"enabled":'}
    ]
  });
  const result=await registry.execute('check_feature_proposal',{id:proposal.id});
  assert.equal(result.status,'failed');
  assert.deepEqual(result.results.map(item=>item.status),['failed','failed']);
  assert.equal(result.executedCode,false);
  assert.equal(agent.getProposal(proposal.id).status,'awaiting_review');
});


test('requires confirmation, installs only into isolated features directory, and rolls back from backup',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rey-safe-install-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const registry=createCapabilityRegistry();
  const agent=createSelfDevelopmentAgent({workspaceDir:path.join(root,'proposals')});
  registerCapabilities(registry,agent,root);
  const installRoot=path.join(root,'installed-features');
  const existing=path.join(installRoot,'features','greeting.js');
  fs.mkdirSync(path.dirname(existing),{recursive:true});
  fs.writeFileSync(existing,'module.exports = "old";\\n');
  const proposal=await registry.execute('draft_feature_proposal',{
    summary:'Update a managed feature',
    files:[
      {path:'features/greeting.js',content:'module.exports = "new";\\n'},
      {path:'features/new-tool.json',content:'{"enabled":true}\\n'}
    ]
  });
  await assert.rejects(
    registry.execute('install_feature_proposal',{id:proposal.id}),
    error=>error.code==='CONFIRMATION_REQUIRED'
  );
  const installed=await registry.execute('install_feature_proposal',{id:proposal.id},{confirmed:true});
  assert.equal(installed.status,'installed');
  assert.equal(installed.activated,false);
  assert.equal(fs.readFileSync(existing,'utf8'),'module.exports = "new";\\n');
  assert.equal(fs.existsSync(path.join(installRoot,'features','new-tool.json')),true);
  const rolledBack=await registry.execute('rollback_feature_install',{transactionId:installed.transactionId},{confirmed:true});
  assert.equal(rolledBack.status,'rolled_back');
  assert.equal(fs.readFileSync(existing,'utf8'),'module.exports = "old";\\n');
  assert.equal(fs.existsSync(path.join(installRoot,'features','new-tool.json')),false);
});

test('rejects installation outside features directory and refuses rollback over later edits',async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'rey-safe-install-guard-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const registry=createCapabilityRegistry();
  const agent=createSelfDevelopmentAgent({workspaceDir:path.join(root,'proposals')});
  registerCapabilities(registry,agent,root);
  const proposal=await registry.execute('draft_feature_proposal',{
    summary:'Attempt a source-root change',
    files:[{path:'main.js',content:'module.exports = true;\\n'}]
  });
  await assert.rejects(
    registry.execute('install_feature_proposal',{id:proposal.id},{confirmed:true}),
    /features\//
  );
  assert.equal(fs.existsSync(path.join(root,'installed-features','main.js')),false);

  const allowed=await registry.execute('draft_feature_proposal',{
    summary:'A managed feature',
    files:[{path:'features/guarded.js',content:'module.exports = 1;\\n'}]
  });
  const installed=await registry.execute('install_feature_proposal',{id:allowed.id},{confirmed:true});
  const target=path.join(root,'installed-features','features','guarded.js');
  fs.writeFileSync(target,'module.exports = 2;\\n');
  await assert.rejects(
    registry.execute('rollback_feature_install',{transactionId:installed.transactionId},{confirmed:true}),
    /file berubah/
  );
  assert.equal(fs.readFileSync(target,'utf8'),'module.exports = 2;\\n');
});
