'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createCapabilityRegistry } = require('../capability-registry');
const { createSelfDevelopmentAgent } = require('../self-development-agent');
const { createSafeInstaller } = require('../self-development-installer');
const { createInstalledFeatureLoader } = require('../installed-feature-loader');
const { registerSelfDevelopmentCapabilities } = require('../self-development-capabilities');

test('runs the approved declarative feature lifecycle from proposal through activation', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rey-self-development-flow-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const installRoot = path.join(root, 'installed-features');
  const registry = createCapabilityRegistry();
  const calls = [];
  registry.register({
    id: 'open_test_url',
    name: 'Buka URL',
    description: 'Membuka URL yang telah divalidasi.',
    parameters: {
      type: 'object',
      properties: { url: { type: 'string', minLength: 8, maxLength: 200 } },
      required: ['url'],
      additionalProperties: false
    }
  }, ({ url }) => { calls.push(url); return 'opened'; });

  const agent = createSelfDevelopmentAgent({ workspaceDir: path.join(root, 'proposals') });
  const loader = createInstalledFeatureLoader({
    registry,
    featuresDir: path.join(installRoot, 'features'),
    statePath: path.join(installRoot, 'active-features.json')
  });
  registerSelfDevelopmentCapabilities(registry, agent, {
    installRoot,
    backupRoot: path.join(root, 'backups'),
    featureLoader: loader
  });

  const manifest = {
    version: 1,
    id: 'custom_open_site',
    name: 'Buka situs pilihan',
    description: 'Membuka situs yang diminta pengguna.',
    parameters: {
      type: 'object',
      properties: { destination: { type: 'string', minLength: 8, maxLength: 200 } },
      required: ['destination'],
      additionalProperties: false
    },
    steps: [{ capability: 'open_test_url', arguments: { url: { $input: 'destination' } } }]
  };
  const proposal = await registry.execute('draft_feature_proposal', {
    summary: 'Tambahkan fitur deklaratif untuk membuka situs.',
    files: [{ path: 'features/open_site.json', content: JSON.stringify(manifest) }]
  });
  const checked = await registry.execute('check_feature_proposal', { id: proposal.id });
  assert.equal(checked.status, 'passed');
  await assert.rejects(
    registry.execute('install_feature_proposal', { id: proposal.id }),
    error => error.code === 'CONFIRMATION_REQUIRED'
  );
  const installed = await registry.execute('install_feature_proposal', { id: proposal.id }, { confirmed: true });
  assert.equal(installed.activated, false);
  assert.equal(registry.has('custom_open_site'), false);
  assert.equal((await registry.execute('list_installed_features', {}))[0].active, false);

  await assert.rejects(
    registry.execute('activate_installed_feature', { featureId: 'custom_open_site' }),
    error => error.code === 'CONFIRMATION_REQUIRED'
  );
  await registry.execute('activate_installed_feature', { featureId: 'custom_open_site' }, { confirmed: true });
  assert.equal(registry.has('custom_open_site'), true);
  const result = await registry.execute('custom_open_site', { destination: 'https://example.com' });
  assert.equal(result.completedSteps, 1);
  assert.deepEqual(calls, ['https://example.com']);

  await registry.execute('deactivate_installed_feature', { featureId: 'custom_open_site' }, { confirmed: true });
  assert.equal(registry.has('custom_open_site'), false);
  const rollback = await registry.execute('rollback_feature_install', { transactionId: installed.transactionId }, { confirmed: true });
  assert.equal(rollback.status, 'rolled_back');
  assert.equal(fs.existsSync(path.join(installRoot, 'features', 'open_site.json')), false);
});
