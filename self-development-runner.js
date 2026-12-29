'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const CHECKABLE_EXTENSIONS = new Set(['.js', '.cjs', '.mjs', '.json']);
const MAX_OUTPUT_BYTES = 8192;

function runNodeCheck(filePath, timeoutMs) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, ['--check', filePath], {
      cwd: path.dirname(filePath),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    let settled = false;
    let timedOut = false;
    const append = chunk => {
      if (output.length < MAX_OUTPUT_BYTES) {
        output += chunk.toString('utf8').slice(0, MAX_OUTPUT_BYTES - output.length);
      }
    };
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    child.on('error', error => finish({ passed: false, output: error.message }));
    child.on('close', code => finish({
      passed: !timedOut && code === 0,
      timedOut,
      output: output.trim()
    }));
  });
}

function createSelfDevelopmentRunner({ agent, timeoutMs = 10000 } = {}) {
  if (!agent || typeof agent.getProposal !== 'function') {
    throw new TypeError('Self-development agent tidak valid');
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) {
    throw new RangeError('Batas waktu pemeriksaan harus 1000-30000 ms');
  }

  async function checkProposal(id) {
    const proposal = agent.getProposal(id);
    if (!proposal) throw new Error('Proposal tidak ditemukan');
    const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rey-proposal-check-'));
    const results = [];
    let failed = false;
    try {
      for (let index = 0; index < proposal.files.length; index++) {
        const file = proposal.files[index];
        const extension = path.extname(file.path).toLowerCase();
        if (!CHECKABLE_EXTENSIONS.has(extension)) {
          results.push({ path: file.path, status: 'skipped', reason: 'Jenis file belum didukung pemeriksaan otomatis' });
          continue;
        }

        const destination = path.join(temporaryRoot, String(index) + extension);
        fs.writeFileSync(destination, file.content, { encoding: 'utf8', flag: 'wx' });
        let result;
        if (extension === '.json') {
          try {
            JSON.parse(file.content);
            result = { passed: true, output: '' };
          } catch (error) {
            result = { passed: false, output: error.message };
          }
        } else {
          result = await runNodeCheck(destination, timeoutMs);
        }
        if (!result.passed) failed = true;
        results.push({
          path: file.path,
          status: result.passed ? 'passed' : 'failed',
          ...(result.timedOut ? { reason: 'Pemeriksaan melewati batas waktu' } : {}),
          ...(result.output ? { output: result.output } : {})
        });
      }
      return {
        proposalId: proposal.id,
        status: failed ? 'failed' : 'passed',
        executedCode: false,
        installed: false,
        results
      };
    } finally {
      fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
  }

  return Object.freeze({ checkProposal });
}

module.exports = { createSelfDevelopmentRunner };
