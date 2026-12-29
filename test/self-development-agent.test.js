'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createSelfDevelopmentAgent } = require('../self-development-agent');

function createFixture(options = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rey-dev-agent-'));
  const agent = createSelfDevelopmentAgent({ workspaceDir: root, ...options });
  return { root, agent, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test('stages proposal files separately from application source', t => {
  const fixture = createFixture();
  t.after(fixture.cleanup);
  const proposal = fixture.agent.stageProposal({
    id: 'feature-one',
    summary: 'Add a sample capability',
    files: [{ path: 'src/sample.js', content: 'module.exports = true;\n' }]
  });
  assert.equal(proposal.status, 'awaiting_review');
  assert.equal(fs.existsSync(path.join(fixture.root, 'proposals', 'feature-one', 'src', 'sample.js')), true);
  assert.equal(fs.existsSync(path.join(fixture.root, 'src', 'sample.js')), false);
});

test('reads and lists staged proposals', t => {
  const fixture = createFixture();
  t.after(fixture.cleanup);
  fixture.agent.stageProposal({
    id: 'readable-proposal',
    summary: 'A readable proposal',
    files: [{ path: 'README.md', content: '# Draft\n' }]
  });
  const proposal = fixture.agent.getProposal('readable-proposal');
  assert.equal(proposal.files[0].content, '# Draft\n');
  assert.equal(fixture.agent.listProposals().length, 1);
});

test('rejects path traversal, absolute paths and secret files', t => {
  const fixture = createFixture();
  t.after(fixture.cleanup);
  for (const filePath of ['../outside.js', '/tmp/outside.js', 'C:\\temp\\outside.js', '.env', 'config/.env.local', '.git/config']) {
    assert.throws(() => fixture.agent.stageProposal({
      summary: 'Unsafe path',
      files: [{ path: filePath, content: 'nope' }]
    }));
  }
});

test('rejects unsupported extensions and duplicate paths', t => {
  const fixture = createFixture();
  t.after(fixture.cleanup);
  assert.throws(() => fixture.agent.stageProposal({
    summary: 'Unsupported file',
    files: [{ path: 'run.exe', content: 'nope' }]
  }), /Ekstensi/);
  assert.throws(() => fixture.agent.stageProposal({
    summary: 'Duplicate paths',
    files: [{ path: 'same.js', content: 'a' }, { path: 'same.js', content: 'b' }]
  }), /duplikat/);
});

test('enforces file count and size limits', t => {
  const fixture = createFixture({ maxFiles: 1, maxFileBytes: 4 });
  t.after(fixture.cleanup);
  assert.throws(() => fixture.agent.stageProposal({
    summary: 'Too many',
    files: [{ path: 'a.js', content: 'a' }, { path: 'b.js', content: 'b' }]
  }), /Jumlah file/);
  assert.throws(() => fixture.agent.stageProposal({
    summary: 'Too large',
    files: [{ path: 'a.js', content: '12345' }]
  }), /terlalu besar/);
});

test('rejects duplicate proposal IDs and invalid identifiers', t => {
  const fixture = createFixture();
  t.after(fixture.cleanup);
  const input = { id: 'same-id', summary: 'Proposal', files: [{ path: 'a.js', content: 'a' }] };
  fixture.agent.stageProposal(input);
  assert.throws(() => fixture.agent.stageProposal(input), /already exists|sudah ada|EEXIST/i);
  assert.throws(() => fixture.agent.getProposal('../outside'), /ID proposal/);
});

test('discards only the selected proposal', t => {
  const fixture = createFixture();
  t.after(fixture.cleanup);
  for (const id of ['keep-this', 'remove-this']) {
    fixture.agent.stageProposal({ id, summary: id, files: [{ path: 'file.js', content: id }] });
  }
  assert.equal(fixture.agent.discardProposal('remove-this'), true);
  assert.equal(fixture.agent.getProposal('remove-this'), null);
  assert.notEqual(fixture.agent.getProposal('keep-this'), null);
  assert.equal(fixture.agent.discardProposal('remove-this'), false);
});

test('does not create an empty proposal when validation fails', t => {
  const fixture = createFixture();
  t.after(fixture.cleanup);
  assert.throws(() => fixture.agent.stageProposal({ summary: '', files: [] }));
  assert.deepEqual(fixture.agent.listProposals(), []);
});
