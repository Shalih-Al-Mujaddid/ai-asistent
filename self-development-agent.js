'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const DEFAULT_EXTENSIONS = new Set(['.js', '.cjs', '.mjs', '.json', '.md', '.html', '.css']);

function createSelfDevelopmentAgent({
  workspaceDir,
  maxFiles = 20,
  maxFileBytes = 256 * 1024,
  allowedExtensions = DEFAULT_EXTENSIONS
} = {}) {
  if (typeof workspaceDir !== 'string' || !workspaceDir.trim()) {
    throw new TypeError('workspaceDir wajib diisi');
  }
  if (!Number.isInteger(maxFiles) || maxFiles < 1 || maxFiles > 100) {
    throw new RangeError('maxFiles harus antara 1 dan 100');
  }
  if (!Number.isInteger(maxFileBytes) || maxFileBytes < 1 || maxFileBytes > 1024 * 1024) {
    throw new RangeError('maxFileBytes harus antara 1 byte dan 1 MiB');
  }

  const root = path.resolve(workspaceDir);
  const proposalsRoot = path.join(root, 'proposals');
  const extensions = new Set([...allowedExtensions].map(ext => String(ext).toLowerCase()));

  function validateId(id) {
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/i.test(id)) {
      throw new TypeError('ID proposal tidak valid');
    }
    return id;
  }

  function validateRelativePath(filePath) {
    if (typeof filePath !== 'string' || !filePath.trim() || filePath.length > 240 || filePath.includes('\0')) {
      throw new TypeError('Path file proposal tidak valid');
    }
    const normalized = filePath.replace(/\\/g, '/');
    const segments = normalized.split('/');
    if (normalized.startsWith('/') || /^[a-z]:/i.test(normalized) ||
        segments.some(part => !part || part === '.' || part === '..' || part.includes(':'))) {
      throw new Error('Path absolut atau traversal tidak diizinkan');
    }
    if (segments.some(part => /^\.env(?:\.|$)/i.test(part) || part === '.git' || part === 'node_modules')) {
      throw new Error('Proposal tidak boleh mengubah file rahasia atau direktori dependensi');
    }
    if (segments.some(part => part.toLowerCase() === 'proposal.json')) {
      throw new Error('Nama proposal.json dicadangkan untuk metadata internal');
    }
    const extension = path.posix.extname(normalized).toLowerCase();
    if (!extensions.has(extension)) throw new Error('Ekstensi file tidak diizinkan: ' + extension);
    return normalized;
  }

  function proposalDirectory(id) {
    const safeId = validateId(id);
    const directory = path.resolve(proposalsRoot, safeId);
    if (!directory.startsWith(proposalsRoot + path.sep)) throw new Error('Lokasi proposal tidak valid');
    return directory;
  }

  function stageProposal({ id = randomUUID(), summary, files } = {}) {
    if (typeof summary !== 'string' || !summary.trim() || summary.length > 4000) {
      throw new TypeError('Ringkasan proposal wajib diisi dan maksimal 4000 karakter');
    }
    if (!Array.isArray(files) || files.length < 1 || files.length > maxFiles) {
      throw new RangeError('Jumlah file proposal tidak valid');
    }

    const safeFiles = files.map(file => {
      if (!file || typeof file !== 'object' || typeof file.content !== 'string') {
        throw new TypeError('Setiap file proposal harus memiliki path dan content teks');
      }
      const relativePath = validateRelativePath(file.path);
      const bytes = Buffer.byteLength(file.content, 'utf8');
      if (bytes > maxFileBytes) throw new RangeError('File proposal terlalu besar: ' + relativePath);
      return { path: relativePath, content: file.content, bytes };
    });
    if (new Set(safeFiles.map(file => file.path)).size !== safeFiles.length) {
      throw new Error('Path file proposal tidak boleh duplikat');
    }

    const directory = proposalDirectory(id);
    fs.mkdirSync(proposalsRoot, { recursive: true });
    fs.mkdirSync(directory, { recursive: false });

    try {
      for (const file of safeFiles) {
        const destination = path.resolve(directory, ...file.path.split('/'));
        if (!destination.startsWith(directory + path.sep)) throw new Error('Path file keluar dari workspace');
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.writeFileSync(destination, file.content, { encoding: 'utf8', flag: 'wx' });
      }
      const manifest = {
        id,
        summary: summary.trim(),
        status: 'awaiting_review',
        createdAt: new Date().toISOString(),
        files: safeFiles.map(({ path: filePath, bytes }) => ({ path: filePath, bytes }))
      };
      fs.writeFileSync(path.join(directory, 'proposal.json'), JSON.stringify(manifest, null, 2), {
        encoding: 'utf8',
        flag: 'wx'
      });
      return manifest;
    } catch (error) {
      fs.rmSync(directory, { recursive: true, force: true });
      throw error;
    }
  }

  function getProposal(id) {
    const directory = proposalDirectory(id);
    const manifestPath = path.join(directory, 'proposal.json');
    if (!fs.existsSync(manifestPath)) return null;
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const files = manifest.files.map(file => {
      const relativePath = validateRelativePath(file.path);
      const destination = path.resolve(directory, ...relativePath.split('/'));
      if (!destination.startsWith(directory + path.sep)) throw new Error('Path proposal tersimpan tidak valid');
      return { path: relativePath, content: fs.readFileSync(destination, 'utf8') };
    });
    return { ...manifest, files };
  }

  function listProposals() {
    if (!fs.existsSync(proposalsRoot)) return [];
    return fs.readdirSync(proposalsRoot, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => {
        try {
          const manifestPath = path.join(proposalsRoot, entry.name, 'proposal.json');
          return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        } catch {
          return null;
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  function discardProposal(id) {
    const directory = proposalDirectory(id);
    if (!fs.existsSync(directory)) return false;
    fs.rmSync(directory, { recursive: true, force: true });
    return true;
  }

  return Object.freeze({ stageProposal, getProposal, listProposals, discardProposal });
}

module.exports = { createSelfDevelopmentAgent };
