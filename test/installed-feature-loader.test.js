'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createCapabilityRegistry } = require('../capability-registry');
const { createInstalledFeatureLoader } = require('../installed-feature-loader');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rey-feature-loader-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const registry = createCapabilityRegistry();
  const calls = [];
  registry.register({
    id: 'open_test_url',
    name: 'Buka URL',
    parameters: {
      type: 'object',
      properties: { url: { type: 'string', minLength: 8, maxLength: 200 } },
      required: ['url'],
      additionalProperties: false
    }
  }, args => { calls.push(args); return { opened: args.url }; });
  registry.register({
    id: 'draft_feature_proposal',
    name: 'Internal proposal tool',
    parameters: { type: 'object', properties: {}, additionalProperties: false }
  }, () => 'blocked');
  registry.register({
    id: 'sensitive_test_action',
    name: 'Aksi sensitif',
    requiresConfirmation: true,
    parameters: { type: 'object', properties: {}, additionalProperties: false }
  }, () => { calls.push('sensitive'); return 'done'; });
  return { root, registry, calls, loader: createInstalledFeatureLoader({ registry, featuresDir: root, statePath: path.join(root, 'state', 'active-features.json') }) };
}

test('loads declarative features that call only registered capabilities', async t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'open_site.json'), JSON.stringify({
    version: 1,
    id: 'custom_open_site',
    name: 'Buka situs pilihan',
    description: 'Membuka URL yang diberikan pengguna.',
    parameters: {
      type: 'object',
      properties: { destination: { type: 'string', minLength: 8, maxLength: 200 } },
      required: ['destination'],
      additionalProperties: false
    },
    steps: [{ capability: 'open_test_url', arguments: { url: { $input: 'destination' } } }]
  }));
  fs.writeFileSync(path.join(f.root, 'ignored.js'), 'process.exit(1);');

  const result = f.loader.activate('custom_open_site');
  assert.equal(result.status, 'activated');
  assert.equal(result.count, 1);
  assert.equal(f.registry.has('custom_open_site'), true);
  const output = await f.registry.execute('custom_open_site', { destination: 'https://example.com' });
  assert.equal(output.completedSteps, 1);
  assert.deepEqual(f.calls, [{ url: 'https://example.com' }]);
  assert.equal(f.registry.has('ignored'), false);
});

test('propagates confirmation to sensitive steps in a dynamic feature', async t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'sensitive.json'), JSON.stringify({
    version: 1,
    id: 'custom_sensitive',
    name: 'Jalankan tindakan sensitif',
    description: 'Menjalankan satu tindakan yang membutuhkan izin.',
    steps: [{ capability: 'sensitive_test_action', arguments: {} }]
  }));
  f.loader.activate('custom_sensitive');
  const definition = f.registry.get('custom_sensitive');
  assert.equal(definition.requiresConfirmation, true);
  await assert.rejects(f.registry.execute('custom_sensitive', {}), error => error.code === 'CONFIRMATION_REQUIRED');
  assert.deepEqual(f.calls, []);
  await f.registry.execute('custom_sensitive', {}, { confirmed: true });
  assert.deepEqual(f.calls, ['sensitive']);
});

test('keeps the previous active set when a new manifest is invalid', t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'first.json'), JSON.stringify({
    version: 1,
    id: 'custom_first',
    name: 'Fitur pertama',
    description: 'Fitur valid.',
    steps: [{ capability: 'open_test_url', arguments: { url: 'https://example.com' } }]
  }));
  f.loader.activate('custom_first');
  assert.equal(f.registry.has('custom_first'), true);
  fs.writeFileSync(path.join(f.root, 'broken.json'), JSON.stringify({
    version: 1,
    id: 'custom_broken',
    name: 'Fitur rusak',
    description: 'Mengacu ke kemampuan yang tidak ada.',
    steps: [{ capability: 'not_registered', arguments: {} }]
  }));
  const reloaded = f.loader.reload();
  assert.equal(reloaded.count, 1);
  assert.equal(f.registry.has('custom_first'), true);
  assert.equal(f.registry.has('custom_broken'), false);
  assert.throws(() => f.loader.activate('custom_broken'), /tidak ditemukan/);
  assert.equal(f.registry.has('custom_first'), true);
});

test('rejects feature IDs, file names, and input mappings that do not match trusted schemas', t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'other.json'), JSON.stringify({
    version: 1,
    id: 'custom_mismatch',
    name: 'ID tidak cocok',
    description: 'Nama file tidak sama dengan ID.',
    steps: [{ capability: 'open_test_url', arguments: { url: 'https://example.com' } }]
  }));
  assert.throws(() => f.loader.activate('custom_other'), /Nama file harus cocok/);
  fs.rmSync(path.join(f.root, 'other.json'));
  fs.writeFileSync(path.join(f.root, 'bad_input.json'), JSON.stringify({
    version: 1,
    id: 'custom_bad_input',
    name: 'Input salah tipe',
    description: 'Input integer dipakai sebagai string.',
    parameters: {
      type: 'object',
      properties: { count: { type: 'integer', minimum: 1 } },
      required: ['count'],
      additionalProperties: false
    },
    steps: [{ capability: 'open_test_url', arguments: { url: { $input: 'count' } } }]
  }));
  assert.throws(() => f.loader.activate('custom_bad_input'), /Tipe input fitur tidak cocok/);
});


test('keeps installed features inactive until explicit approval and persists activation state', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rey-feature-activation-state-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const featuresDir = path.join(root, 'features');
  const statePath = path.join(root, 'active-features.json');
  fs.mkdirSync(featuresDir, { recursive: true });
  fs.writeFileSync(path.join(featuresDir, 'open_site.json'), JSON.stringify({
    version: 1,
    id: 'custom_open_site',
    name: 'Buka situs',
    description: 'Fitur yang menunggu persetujuan.',
    steps: [{ capability: 'open_test_url', arguments: { url: 'https://example.com' } }]
  }));
  const registry = createCapabilityRegistry();
  registry.register({
    id: 'open_test_url',
    parameters: { type: 'object', properties: { url: { type: 'string', minLength: 8 } }, required: ['url'], additionalProperties: false }
  }, () => true);
  const loader = createInstalledFeatureLoader({ registry, featuresDir, statePath });
  assert.equal(loader.listInstalled()[0].active, false);
  assert.equal(registry.has('custom_open_site'), false);
  loader.activate('custom_open_site');
  assert.equal(registry.has('custom_open_site'), true);

  const restartedRegistry = createCapabilityRegistry();
  restartedRegistry.register({
    id: 'open_test_url',
    parameters: { type: 'object', properties: { url: { type: 'string', minLength: 8 } }, required: ['url'], additionalProperties: false }
  }, () => true);
  const restartedLoader = createInstalledFeatureLoader({ registry: restartedRegistry, featuresDir, statePath });
  restartedLoader.reload();
  assert.equal(restartedRegistry.has('custom_open_site'), true);
  restartedLoader.deactivate('custom_open_site');
  assert.equal(restartedRegistry.has('custom_open_site'), false);
  assert.deepEqual(JSON.parse(fs.readFileSync(statePath, 'utf8')).active, []);
});


test('rejects internal development tools and unsafe regular expressions in generated manifests', t => {
  const f = fixture(t);
  fs.writeFileSync(path.join(f.root, 'internal.json'), JSON.stringify({
    version: 1,
    id: 'custom_internal',
    name: 'Alat internal',
    description: 'Mencoba memanggil alat pengembangan.',
    steps: [{ capability: 'draft_feature_proposal', arguments: {} }]
  }));
  assert.throws(() => f.loader.activate('custom_internal'), /alat pengembangan internal/);
  fs.rmSync(path.join(f.root, 'internal.json'));
  fs.writeFileSync(path.join(f.root, 'regex.json'), JSON.stringify({
    version: 1,
    id: 'custom_regex',
    name: 'Regex berisiko',
    description: 'Mencoba menggunakan regex yang tidak dibatasi.',
    parameters: {
      type: 'object',
      properties: { value: { type: 'string', pattern: '^(a+)+$' } },
      required: ['value'],
      additionalProperties: false
    },
    steps: [{ capability: 'open_test_url', arguments: { url: 'https://example.com' } }]
  }));
  assert.throws(() => f.loader.activate('custom_regex'), /Pattern regex tidak diizinkan/);
});


test('hot reload swaps an active declarative workflow without restarting the app', async t => {
  const f = fixture(t);
  const file = path.join(f.root, 'open_site.json');
  const manifest = url => ({
    version: 1,
    id: 'custom_open_site',
    name: 'Buka situs',
    description: 'Membuka situs yang telah ditentukan.',
    steps: [{ capability: 'open_test_url', arguments: { url } }]
  });
  fs.writeFileSync(file, JSON.stringify(manifest('https://first.example')));
  f.loader.activate('custom_open_site');
  await f.registry.execute('custom_open_site', {});
  assert.equal(f.calls[0].url, 'https://first.example');

  fs.writeFileSync(file, JSON.stringify(manifest('https://second.example')));
  await f.registry.execute('custom_open_site', {});
  assert.equal(f.calls[1].url, 'https://first.example');
  f.loader.reload();
  await f.registry.execute('custom_open_site', {});
  assert.equal(f.calls[2].url, 'https://second.example');
});
