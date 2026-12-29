'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createCapabilityRegistry } = require('../capability-registry');
const { createSelfDevelopmentAgent } = require('../self-development-agent');
const { createBackgroundWorkspace } = require('../background-workspace');
const { registerSelfDevelopmentCapabilities } = require('../self-development-capabilities');

test('registers background submission, status, and history capabilities', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rey-background-capabilities-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const agent = createSelfDevelopmentAgent({ workspaceDir: path.join(root, 'proposals') });
  const proposal = agent.stageProposal({
    summary: 'Capability integration fixture',
    files: [{ path: 'features/demo.js', content: 'module.exports = 1;\\n' }]
  });
  const workspace = createBackgroundWorkspace({ agent, storePath: path.join(root, 'jobs.json') });
  t.after(() => workspace.close());
  const registry = createCapabilityRegistry();
  registerSelfDevelopmentCapabilities(registry, agent, {
    backgroundWorkspace: workspace,
    installRoot: path.join(root, 'installed'),
    backupRoot: path.join(root, 'backups')
  });

  const submitted = await registry.execute('start_background_feature_check', { id: proposal.id });
  assert.equal(submitted.status, 'queued');
  let job = await registry.execute('get_background_job_status', { jobId: submitted.jobId });
  for (let attempt = 0; attempt < 100 && job.status !== 'completed' && job.status !== 'failed'; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 50));
    job = await registry.execute('get_background_job_status', { jobId: submitted.jobId });
  }
  assert.equal(job.status, 'completed', job.error || 'worker did not complete');
  const history = await registry.execute('list_background_jobs', {});
  assert.equal(history[0].id, submitted.jobId);
  assert.equal(history[0].result.executedCode, false);
  assert.equal(history[0].result.installed, false);
});
