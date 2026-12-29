'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const CHECKABLE = new Set(['.js', '.cjs', '.mjs', '.json']);
const MAX_OUTPUT = 8192;

function checkJavaScript(filePath, timeoutMs) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, ['--check', filePath], {
      cwd: path.dirname(filePath),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    let timedOut = false;
    let settled = false;
    const append = chunk => {
      if (output.length < MAX_OUTPUT) output += chunk.toString('utf8').slice(0, MAX_OUTPUT - output.length);
    };
    child.stdout.on('data', append);
    child.stderr.on('data', append);
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    child.on('error', error => finish({ passed: false, output: error.message }));
    child.on('close', code => finish({ passed: !timedOut && code === 0, timedOut, output: output.trim() }));
  });
}

async function check(files, timeoutMs) {
  if (!Array.isArray(files) || files.length < 1 || files.length > 20) throw new Error('Daftar file tugas tidak valid');
  let totalBytes = 0;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rey-background-check-'));
  const results = [];
  let failed = false;
  try {
    for (let index = 0; index < files.length; index++) {
      const file = files[index];
      if (!file || typeof file.path !== 'string' || typeof file.content !== 'string') throw new Error('Data file tugas tidak valid');
      const extension = path.extname(file.path).toLowerCase();
      const bytes = Buffer.byteLength(file.content, 'utf8');
      totalBytes += bytes;
      if (bytes > 256 * 1024 || totalBytes > 1024 * 1024) throw new Error('Ukuran file tugas melebihi batas');
      if (!CHECKABLE.has(extension)) {
        results.push({ path: file.path, status: 'skipped', reason: 'Jenis file belum didukung pemeriksaan otomatis' });
        continue;
      }
      const destination = path.join(root, String(index) + extension);
      fs.writeFileSync(destination, file.content, { flag: 'wx', encoding: 'utf8' });
      let result;
      if (extension === '.json') {
        try { JSON.parse(file.content); result = { passed: true, output: '' }; }
        catch (error) { result = { passed: false, output: error.message }; }
      } else {
        result = await checkJavaScript(destination, timeoutMs);
      }
      if (!result.passed) failed = true;
      results.push({
        path: file.path,
        status: result.passed ? 'passed' : 'failed',
        ...(result.timedOut ? { reason: 'Pemeriksaan melewati batas waktu' } : {}),
        ...(result.output ? { output: result.output } : {})
      });
    }
    return { status: failed ? 'failed' : 'passed', executedCode: false, installed: false, results };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

process.on('message', async message => {
  if (!message || message.type !== 'check' || typeof message.jobId !== 'string') return;
  try {
    const result = await check(message.files, message.timeoutMs);
    process.send?.({ type: 'result', jobId: message.jobId, result });
  } catch (error) {
    process.send?.({ type: 'error', jobId: message.jobId, error: String(error.message || error).slice(0, 500) });
  }
});
