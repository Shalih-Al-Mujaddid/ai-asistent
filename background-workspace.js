'use strict';

const { fork } = require('node:child_process');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

function createBackgroundWorkspace({ agent, maxQueuedJobs = 20, timeoutMs = 10000 } = {}) {
  if (!agent || typeof agent.getProposal !== 'function') throw new TypeError('Self-development agent tidak valid');
  if (!Number.isInteger(maxQueuedJobs) || maxQueuedJobs < 1 || maxQueuedJobs > 100) throw new RangeError('Batas antrean tidak valid');
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 30000) throw new RangeError('Batas waktu worker tidak valid');

  const workerPath = path.join(__dirname, 'background-workspace-worker.js');
  const jobs = new Map();
  const queue = [];
  let child = null;
  let active = null;
  let closed = false;
  let restartTimer = null;

  function startWorker() {
    if (closed || child) return;
    const instance = fork(workerPath, [], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    child = instance;
    instance.on('message', message => {
      if (!active || !message || message.jobId !== active.id) return;
      clearTimeout(active.timer);
      const job = jobs.get(active.id);
      if (message.type === 'result') {
        Object.assign(job, { status: 'completed', result: message.result, completedAt: new Date().toISOString() });
      } else {
        Object.assign(job, { status: 'failed', error: String(message.error || 'Worker gagal'), completedAt: new Date().toISOString() });
      }
      active = null;
      pump();
    });
    instance.on('exit', (code, signal) => {
      if (child !== instance) return;
      child = null;
      if (active) {
        clearTimeout(active.timer);
        const job = jobs.get(active.id);
        if (job) Object.assign(job, { status: 'failed', error: 'Worker berhenti sebelum tugas selesai (' + (signal || code) + ')', completedAt: new Date().toISOString() });
        active = null;
      }
      if (!closed && queue.length) {
        restartTimer = setTimeout(() => { restartTimer = null; startWorker(); pump(); }, 100);
      }
    });
    instance.on('error', error => {
      if (active) {
        clearTimeout(active.timer);
        const job = jobs.get(active.id);
        if (job) Object.assign(job, { status: 'failed', error: error.message, completedAt: new Date().toISOString() });
        active = null;
      }
    });
  }

  function pump() {
    if (closed || active || !queue.length) return;
    if (!child) { startWorker(); if (!child) return; }
    const task = queue.shift();
    const job = jobs.get(task.id);
    if (!job) { pump(); return; }
    job.status = 'running';
    job.startedAt = new Date().toISOString();
    const timer = setTimeout(() => {
      if (!active || active.id !== task.id) return;
      Object.assign(job, { status: 'failed', error: 'Pemeriksaan melewati batas waktu worker', completedAt: new Date().toISOString() });
      active = null;
      const failedWorker = child;
      child = null;
      failedWorker?.kill();
      pump();
    }, timeoutMs + 2000);
    active = { id: task.id, timer };
    try {
      child.send({ type: 'check', jobId: task.id, files: task.files, timeoutMs });
    } catch (error) {
      clearTimeout(timer);
      active = null;
      Object.assign(job, { status: 'failed', error: error.message, completedAt: new Date().toISOString() });
      pump();
    }
  }

  function submitProposalCheck(proposalId) {
    if (closed) throw new Error('Background Workspace sudah ditutup');
    const proposal = agent.getProposal(proposalId);
    if (!proposal) throw new Error('Proposal tidak ditemukan');
    if (queue.length + (active ? 1 : 0) >= maxQueuedJobs) throw new Error('Antrean pengembangan sedang penuh');
    const id = randomUUID();
    jobs.set(id, {
      id, type: 'proposal_syntax_check', proposalId,
      status: 'queued', createdAt: new Date().toISOString()
    });
    queue.push({ id, files: proposal.files.map(file => ({ path: file.path, content: file.content })) });
    pump();
    return { jobId: id, proposalId, status: 'queued', message: 'Pemeriksaan dimasukkan ke antrean worker terpisah.' };
  }

  function getJob(id) {
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) throw new TypeError('ID pekerjaan tidak valid');
    const job = jobs.get(id);
    return job ? JSON.parse(JSON.stringify(job)) : null;
  }

  function listJobs() {
    return [...jobs.values()].map(job => JSON.parse(JSON.stringify(job))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  function close() {
    closed = true;
    if (restartTimer) clearTimeout(restartTimer);
    for (const task of queue.splice(0)) {
      const job = jobs.get(task.id);
      if (job) Object.assign(job, { status: 'cancelled', error: 'Aplikasi ditutup', completedAt: new Date().toISOString() });
    }
    if (active) {
      clearTimeout(active.timer);
      const job = jobs.get(active.id);
      if (job) Object.assign(job, { status: 'cancelled', error: 'Aplikasi ditutup', completedAt: new Date().toISOString() });
      active = null;
    }
    child?.kill();
    child = null;
  }

  return Object.freeze({ submitProposalCheck, getJob, listJobs, close });
}

module.exports = { createBackgroundWorkspace };
