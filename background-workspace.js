'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { fork } = require('node:child_process');
const { randomUUID } = require('node:crypto');

function createBackgroundWorkspace({
  agent,
  maxQueuedJobs = 20,
  timeoutMs = 10000,
  storePath = null,
  maxHistory = 50
} = {}) {
  if (!agent || typeof agent.getProposal !== 'function') throw new TypeError('Self-development agent tidak valid');
  if (!Number.isInteger(maxQueuedJobs) || maxQueuedJobs < 1 || maxQueuedJobs > 100) throw new RangeError('Batas antrean tidak valid');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) throw new RangeError('Batas waktu worker tidak valid');
  if (!Number.isInteger(maxHistory) || maxHistory < 10 || maxHistory > 200) throw new RangeError('Batas riwayat pekerjaan tidak valid');
  if (storePath !== null && (typeof storePath !== 'string' || !storePath.trim())) throw new TypeError('Lokasi penyimpanan pekerjaan tidak valid');

  const workerPath = path.join(__dirname, 'background-workspace-worker.js');
  const jobs = new Map();
  const queue = [];
  let child = null;
  let active = null;
  let closed = false;
  let restartTimer = null;
  let storeError = null;

  function persist() {
    if (!storePath) return;
    const directory = path.dirname(path.resolve(storePath));
    fs.mkdirSync(directory, { recursive: true });
    const temporary = path.resolve(storePath) + '.tmp-' + randomUUID();
    const all = [...jobs.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const pending = all.filter(job => job.status === 'queued' || job.status === 'running');
    const finished = all.filter(job => job.status !== 'queued' && job.status !== 'running').slice(-maxHistory);
    const keep = new Set([...pending, ...finished].map(job => job.id));
    for (const id of jobs.keys()) if (!keep.has(id)) jobs.delete(id);
    const snapshot = [...pending, ...finished].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    try {
      fs.writeFileSync(temporary, JSON.stringify({ version: 1, jobs: snapshot }, null, 2), { encoding: 'utf8', flag: 'wx', mode: 0o600 });
      fs.renameSync(temporary, path.resolve(storePath));
    } finally {
      if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
    }
  }

  function safeJob(job) {
    if (!job || typeof job !== 'object' || typeof job.id !== 'string' ||
        !/^[0-9a-f-]{36}$/i.test(job.id) || typeof job.proposalId !== 'string' ||
        !['queued', 'running', 'completed', 'failed', 'cancelled'].includes(job.status)) return null;
    return {
      id: job.id,
      type: 'proposal_syntax_check',
      proposalId: job.proposalId,
      status: job.status,
      createdAt: typeof job.createdAt === 'string' ? job.createdAt : new Date().toISOString(),
      ...(typeof job.startedAt === 'string' ? { startedAt: job.startedAt } : {}),
      ...(typeof job.completedAt === 'string' ? { completedAt: job.completedAt } : {}),
      ...(typeof job.error === 'string' ? { error: job.error.slice(0, 500) } : {}),
      ...(job.result && typeof job.result === 'object' ? { result: job.result } : {}),
      ...(job.interrupted === true ? { interrupted: true } : {})
    };
  }

  function restore() {
    if (!storePath || !fs.existsSync(storePath)) return;
    try {
      const data = JSON.parse(fs.readFileSync(storePath, 'utf8'));
      if (!data || data.version !== 1 || !Array.isArray(data.jobs)) throw new Error('Format riwayat pekerjaan tidak didukung');
      for (const entry of data.jobs.slice(-(maxHistory + maxQueuedJobs))) {
        const job = safeJob(entry);
        if (!job) continue;
        if (job.status === 'running' || job.status === 'queued') {
          job.status = 'queued';
          job.interrupted = true;
          delete job.startedAt;
          delete job.completedAt;
          queue.push(job.id);
        }
        jobs.set(job.id, job);
      }
      persist();
    } catch (error) {
      // Keep the original file for diagnosis and refuse new jobs until it is repaired.
      storeError = error;
    }
  }

  function updateJob(id, patch) {
    const job = jobs.get(id);
    if (!job) return;
    Object.assign(job, patch);
    try { persist(); } catch (error) { storeError = error; }
  }

  function startWorker() {
    if (closed || child) return false;
    let instance;
    try {
      instance = fork(workerPath, [], {
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
        windowsHide: true,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
      });
    } catch (error) {
      if (active) {
        clearTimeout(active.timer);
        updateJob(active.id, { status: 'failed', error: String(error.message).slice(0, 500), completedAt: new Date().toISOString() });
        active = null;
      }
      return false;
    }
    child = instance;

    instance.on('message', message => {
      if (!active || !message || message.jobId !== active.id) return;
      clearTimeout(active.timer);
      if (message.type === 'result') {
        updateJob(active.id, { status: 'completed', result: message.result, completedAt: new Date().toISOString() });
      } else {
        updateJob(active.id, { status: 'failed', error: String(message.error || 'Worker gagal').slice(0, 500), completedAt: new Date().toISOString() });
      }
      active = null;
      pump();
    });

    instance.on('exit', (code, signal) => {
      if (child !== instance) return;
      child = null;
      if (active) {
        clearTimeout(active.timer);
        updateJob(active.id, {
          status: 'failed',
          error: 'Worker berhenti sebelum tugas selesai (' + (signal || code) + ')',
          completedAt: new Date().toISOString()
        });
        active = null;
      }
      if (!closed && queue.length) {
        restartTimer = setTimeout(() => {
          restartTimer = null;
          startWorker();
          pump();
        }, 100);
      }
    });

    instance.on('error', error => {
      if (child !== instance) return;
      child.kill();
      if (active) {
        clearTimeout(active.timer);
        updateJob(active.id, { status: 'failed', error: String(error.message).slice(0, 500), completedAt: new Date().toISOString() });
        active = null;
      }
    });
    return true;
  }

  function pump() {
    if (closed || active || !queue.length) return;
    if (!child && !startWorker()) {
      const unavailableId = queue.shift();
      updateJob(unavailableId, { status: 'failed', error: 'Worker tidak dapat dijalankan pada perangkat ini', completedAt: new Date().toISOString() });
      return pump();
    }
    const id = queue.shift();
    const job = jobs.get(id);
    if (!job) return pump();
    let proposal;
    try {
      proposal = agent.getProposal(job.proposalId);
      if (!proposal) throw new Error('Proposal tidak ditemukan saat worker mulai');
    } catch (error) {
      updateJob(id, { status: 'failed', error: String(error.message).slice(0, 500), completedAt: new Date().toISOString() });
      return pump();
    }

    updateJob(id, { status: 'running', startedAt: new Date().toISOString(), interrupted: false });
    const timer = setTimeout(() => {
      if (!active || active.id !== id) return;
      updateJob(id, { status: 'failed', error: 'Pemeriksaan melewati batas waktu worker', completedAt: new Date().toISOString() });
      active = null;
      const failedWorker = child;
      child = null;
      failedWorker?.kill();
      pump();
    }, timeoutMs + 2000);
    active = { id, timer };
    try {
      child.send({
        type: 'check',
        jobId: id,
        files: proposal.files.map(file => ({ path: file.path, content: file.content })),
        timeoutMs
      });
    } catch (error) {
      clearTimeout(timer);
      active = null;
      updateJob(id, { status: 'failed', error: String(error.message).slice(0, 500), completedAt: new Date().toISOString() });
      pump();
    }
  }

  restore();
  pump();

  function submitProposalCheck(proposalId) {
    if (closed) throw new Error('Background Workspace sudah ditutup');
    if (storeError) throw new Error('Penyimpanan riwayat pekerjaan bermasalah; periksa background-jobs.json sebelum mengirim tugas baru');
    const proposal = agent.getProposal(proposalId);
    if (!proposal) throw new Error('Proposal tidak ditemukan');
    if (queue.length + (active ? 1 : 0) >= maxQueuedJobs) throw new Error('Antrean pengembangan sedang penuh');
    const id = randomUUID();
    const job = {
      id,
      type: 'proposal_syntax_check',
      proposalId,
      status: 'queued',
      createdAt: new Date().toISOString()
    };
    jobs.set(id, job);
    queue.push(id);
    try {
      persist();
    } catch (error) {
      storeError = error;
      queue.splice(queue.indexOf(id), 1);
      jobs.delete(id);
      throw new Error('Pekerjaan tidak dapat disimpan: ' + error.message);
    }
    pump();
    return { jobId: id, proposalId, status: 'queued', message: 'Pemeriksaan masuk antrean worker terpisah.' };
  }

  function getJob(id) {
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new TypeError('ID pekerjaan tidak valid');
    const job = jobs.get(id);
    return job ? JSON.parse(JSON.stringify(job)) : null;
  }

  function listJobs() {
    return [...jobs.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(job => JSON.parse(JSON.stringify(job)));
  }

  function close() {
    if (closed) return;
    closed = true;
    if (restartTimer) clearTimeout(restartTimer);
    for (const id of queue.splice(0)) {
      updateJob(id, { status: 'cancelled', error: 'Aplikasi ditutup sebelum tugas dimulai', completedAt: new Date().toISOString() });
    }
    if (active) {
      clearTimeout(active.timer);
      updateJob(active.id, { status: 'cancelled', error: 'Aplikasi ditutup sebelum tugas selesai', completedAt: new Date().toISOString() });
      active = null;
    }
    child?.kill();
    child = null;
  }

  return Object.freeze({ submitProposalCheck, getJob, listJobs, close });
}

module.exports = { createBackgroundWorkspace };
