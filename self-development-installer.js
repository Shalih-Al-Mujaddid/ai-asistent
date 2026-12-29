'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { randomUUID } = require('node:crypto');

const ALLOWED_EXTENSIONS = new Set(['.js', '.cjs', '.mjs', '.json', '.md', '.html', '.css']);
const MAX_FILES = 20;
const MAX_FILE_BYTES = 256 * 1024;
const MAX_TOTAL_BYTES = 1024 * 1024;

function createSafeInstaller({ agent, installRoot, backupRoot } = {}) {
  if (!agent || typeof agent.getProposal !== 'function') throw new TypeError('Self-development agent tidak valid');
  if (typeof installRoot !== 'string' || !installRoot.trim()) throw new TypeError('Direktori pemasangan wajib diisi');
  if (typeof backupRoot !== 'string' || !backupRoot.trim()) throw new TypeError('Direktori backup wajib diisi');

  const root = path.resolve(installRoot);
  const backups = path.resolve(backupRoot);

  function ensureSafeDirectory(directory) {
    fs.mkdirSync(directory, { recursive: true });
    const stat = fs.lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Direktori kerja tidak boleh berupa symbolic link');
  }

  function validateRelativePath(filePath) {
    if (typeof filePath !== 'string' || !filePath.trim() || filePath.length > 240 || filePath.includes('\0')) {
      throw new TypeError('Path pemasangan tidak valid');
    }
    const normalized = filePath.replace(/\\/g, '/');
    const parts = normalized.split('/');
    if (normalized.startsWith('/') || /^[a-z]:/i.test(normalized) ||
        parts.some(part => !part || part === '.' || part === '..' || part.includes(':') || part.startsWith('.'))) {
      throw new Error('Path absolut, traversal, dan file tersembunyi tidak diizinkan');
    }
    if (parts[0] !== 'features' || parts.length < 2) {
      throw new Error('Pemasangan hanya diizinkan di dalam direktori features/');
    }
    const extension = path.posix.extname(normalized).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(extension)) throw new Error('Ekstensi file tidak diizinkan: ' + extension);
    return normalized;
  }

  function targetFor(relativePath, createParents = false) {
    const destination = path.resolve(root, ...relativePath.split('/'));
    if (!destination.startsWith(root + path.sep)) throw new Error('Path pemasangan keluar dari direktori fitur');
    let current = root;
    const parts = relativePath.split('/');
    for (let index = 0; index < parts.length - 1; index++) {
      current = path.join(current, parts[index]);
      if (fs.existsSync(current)) {
        const stat = fs.lstatSync(current);
        if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Direktori target tidak aman: ' + parts[index]);
      } else if (createParents) {
        fs.mkdirSync(current);
      }
    }
    if (fs.existsSync(destination)) {
      const stat = fs.lstatSync(destination);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Target harus berupa file biasa: ' + relativePath);
    }
    return destination;
  }

  function atomicWrite(destination, content, transactionId) {
    const temporary = destination + '.rey-tmp-' + transactionId;
    try {
      fs.writeFileSync(temporary, content, { flag: 'wx', mode: 0o600 });
      fs.renameSync(temporary, destination);
    } finally {
      if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
    }
  }

  function hash(content) {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  function readTransaction(transactionId) {
    if (typeof transactionId !== 'string' || !/^[0-9a-f-]{36}$/i.test(transactionId)) {
      throw new TypeError('ID transaksi tidak valid');
    }
    const directory = path.join(backups, transactionId);
    const manifestPath = path.join(directory, 'manifest.json');
    if (!fs.existsSync(manifestPath)) throw new Error('Transaksi pemasangan tidak ditemukan');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.id !== transactionId || !Array.isArray(manifest.files)) throw new Error('Metadata transaksi tidak valid');
    return { directory, manifest, manifestPath };
  }

  function installProposal(id) {
    const proposal = agent.getProposal(id);
    if (!proposal) throw new Error('Proposal tidak ditemukan');
    if (proposal.status !== 'awaiting_review') throw new Error('Proposal sudah diproses dan tidak dapat dipasang ulang');
    if (!Array.isArray(proposal.files) || proposal.files.length < 1 || proposal.files.length > MAX_FILES) {
      throw new Error('Jumlah file proposal tidak valid');
    }

    ensureSafeDirectory(root);
    ensureSafeDirectory(backups);
    const files = proposal.files.map(file => {
      const relativePath = validateRelativePath(file.path);
      if (typeof file.content !== 'string') throw new TypeError('Isi proposal harus berupa teks');
      const bytes = Buffer.byteLength(file.content, 'utf8');
      if (bytes > MAX_FILE_BYTES) throw new RangeError('File terlalu besar: ' + relativePath);
      return { path: relativePath, content: file.content, bytes };
    });
    if (new Set(files.map(file => file.path.toLowerCase())).size !== files.length) {
      throw new Error('Path file duplikat atau berbeda hanya pada huruf besar/kecil');
    }
    if (files.reduce((sum, file) => sum + file.bytes, 0) > MAX_TOTAL_BYTES) {
      throw new RangeError('Total ukuran proposal melebihi 1 MiB');
    }

    const transactionId = randomUUID();
    const transactionDir = path.join(backups, transactionId);
    fs.mkdirSync(transactionDir, { recursive: false });
    const records = [];
    let preserveTransaction = false;
    try {
      for (const file of files) {
        const destination = targetFor(file.path, true);
        const existed = fs.existsSync(destination);
        const previous = existed ? fs.readFileSync(destination) : null;
        const backupPath = existed ? file.path + '.backup' : null;
        if (existed) {
          const backupDestination = path.resolve(transactionDir, ...backupPath.split('/'));
          fs.mkdirSync(path.dirname(backupDestination), { recursive: true });
          fs.writeFileSync(backupDestination, previous, { flag: 'wx', mode: 0o600 });
        }
        records.push({
          path: file.path,
          existed,
          backupPath,
          previousHash: existed ? hash(previous) : null,
          installedHash: hash(file.content)
        });
      }

      const manifest = {
        id: transactionId,
        proposalId: proposal.id,
        createdAt: new Date().toISOString(),
        status: 'installing',
        files: records
      };
      fs.writeFileSync(path.join(transactionDir, 'manifest.json'), JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 });

      const written = [];
      try {
        for (let index = 0; index < files.length; index++) {
          const file = files[index];
          const record = records[index];
          const destination = targetFor(file.path, true);
          const existsNow = fs.existsSync(destination);
          if (record.existed !== existsNow) throw new Error('Target berubah selama pemasangan: ' + file.path);
          if (existsNow && hash(fs.readFileSync(destination)) !== record.previousHash) {
            throw new Error('Target berubah selama pemasangan: ' + file.path);
          }
          atomicWrite(destination, file.content, transactionId);
          written.push(record);
        }
      } catch (error) {
        let restoreError = null;
        for (const record of written.reverse()) {
          try {
            const destination = targetFor(record.path, true);
            if (record.existed) {
              const backup = fs.readFileSync(path.resolve(transactionDir, ...record.backupPath.split('/')));
              atomicWrite(destination, backup, transactionId + '-restore');
            } else {
              fs.rmSync(destination, { force: true });
            }
          } catch (failure) {
            restoreError = failure;
          }
        }
        if (restoreError) {
          preserveTransaction = true;
          manifest.status = 'recovery_required';
          manifest.error = String(restoreError.message).slice(0, 500);
          fs.writeFileSync(path.join(transactionDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
          throw new Error('Pemasangan gagal dan pemulihan otomatis belum selesai. Backup dipertahankan: ' + restoreError.message);
        }
        throw error;
      }

      manifest.status = 'installed';
      fs.writeFileSync(path.join(transactionDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
      return {
        transactionId,
        proposalId: proposal.id,
        status: 'installed',
        installed: true,
        activated: false,
        files: records.map(record => record.path)
      };
    } catch (error) {
      if (!preserveTransaction && fs.existsSync(transactionDir)) fs.rmSync(transactionDir, { recursive: true, force: true });
      throw error;
    }
  }

  function rollback(transactionId) {
    ensureSafeDirectory(root);
    ensureSafeDirectory(backups);
    const { directory, manifest, manifestPath } = readTransaction(transactionId);
    if (manifest.status !== 'installed') throw new Error('Hanya transaksi berstatus installed yang dapat di-rollback');

    for (const record of manifest.files) {
      const relativePath = validateRelativePath(record.path);
      const destination = targetFor(relativePath, false);
      if (!fs.existsSync(destination) || hash(fs.readFileSync(destination)) !== record.installedHash) {
        throw new Error('Rollback dibatalkan karena file berubah setelah pemasangan: ' + relativePath);
      }
    }

    const restored = [];
    try {
      for (const record of [...manifest.files].reverse()) {
        const destination = targetFor(record.path, true);
        if (record.existed) {
          const backup = fs.readFileSync(path.resolve(directory, ...record.backupPath.split('/')));
          atomicWrite(destination, backup, transactionId + '-rollback');
        } else {
          fs.rmSync(destination, { force: true });
        }
        restored.push(record.path);
      }
      manifest.status = 'rolled_back';
      manifest.rolledBackAt = new Date().toISOString();
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
      return { transactionId, status: 'rolled_back', restored };
    } catch (error) {
      throw new Error('Rollback tidak selesai: ' + error.message);
    }
  }

  return Object.freeze({ installProposal, rollback });
}

module.exports = { createSafeInstaller };
