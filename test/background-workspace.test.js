'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSelfDevelopmentAgent } = require('../self-development-agent');
const { createBackgroundWorkspace } = require('../background-workspace');

test('queues proposal checks in a separate worker and reports their result', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rey-background-workspace-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const agent = createSelfDevelopmentAgent({ workspaceDir: path.join(root, 'proposals') });
  const proposal = agent.stageProposal({
    summary: 'Background worker test',
    files: [
      { path: 'features/valid.js', content: 'module.exports = 42;\n' },
      { path: 'features/settings.json', content: '{"enabled":true}\n' }
    ]
  });
  const workspace = createBackgroundWorkspace({ agent });
  t.after(() => workspace.close());

  const submitted = workspace.submitProposalCheck(proposal.id);
  assert.equal(submitted.status, 'queued');
  let job = workspace.getJob(submitted.jobId);
  for (let attempt = 0; attempt < 100 && job.status !== 'completed' && job.status !== 'failed'; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    job = workspace.getJob(submitted.jobId);
  }
  assert.equal(job.status, 'completed', job.error || 'worker did not complete');
  assert.equal(job.result.status, 'passed');
  assert.equal(job.result.executedCode, false);
  assert.equal(job.result.installed, false);
  assert.equal(agent.getProposal(proposal.id).status, 'awaiting_review');
});

test('rejects unknown proposals and returns isolated job status', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rey-background-workspace-invalid-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const agent = createSelfDevelopmentAgent({ workspaceDir: root });
  const workspace = createBackgroundWorkspace({ agent });
  t.after(() => workspace.close());
  assert.throws(() => workspace.submitProposalCheck('missing-proposal'), /tidak ditemukan/);
  assert.equal(workspace.getJob('00000000-0000-0000-0000-000000000000'), null);
});


test('persists completed job history across workspace restarts without storing proposal source in the job index', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rey-background-persistence-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const storePath = path.join(root, 'background-jobs.json');
  const agent = createSelfDevelopmentAgent({ workspaceDir: path.join(root, 'proposals') });
  const proposal = agent.stageProposal({
    summary: 'Persistent job fixture',
    files: [{ path: 'features/persist.js', content: 'module.exports = true;\\n' }]
  });
  const first = createBackgroundWorkspace({ agent, storePath });
  const submitted = first.submitProposalCheck(proposal.id);
  let job = first.getJob(submitted.jobId);
  for (let attempt = 0; attempt < 100 && job.status !== 'completed' && job.status !== 'failed'; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    job = first.getJob(submitted.jobId);
  }
  assert.equal(job.status, 'completed', job.error || 'worker did not complete');
  first.close();

  const persisted = fs.readFileSync(storePath, 'utf8');
  assert.equal(persisted.includes('module.exports = true'), false);
  const second = createBackgroundWorkspace({ agent, storePath });
  t.after(() => second.close());
  assert.equal(second.getJob(submitted.jobId).status, 'completed');
  assert.equal(second.listJobs()[0].id, submitted.jobId);
});
