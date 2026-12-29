'use strict';

const { createSelfDevelopmentRunner } = require('./self-development-runner');
const { createSafeInstaller } = require('./self-development-installer');

const noArgs = { type: 'object', properties: {}, additionalProperties: false };
const proposalId = {
  type: 'object',
  properties: { id: { type: 'string', minLength: 1, maxLength: 64, pattern: '^[a-zA-Z0-9][a-zA-Z0-9-]{0,63}$' } },
  required: ['id'],
  additionalProperties: false
};
const transactionId = {
  type: 'object',
  properties: { transactionId: { type: 'string', minLength: 36, maxLength: 36, pattern: '^[0-9a-f-]{36}$' } },
  required: ['transactionId'],
  additionalProperties: false
};
const proposalFiles = {
  type: 'array',
  minItems: 1,
  maxItems: 20,
  items: {
    type: 'object',
    properties: {
      path: { type: 'string', minLength: 1, maxLength: 240 },
      content: { type: 'string', maxLength: 262144 }
    },
    required: ['path', 'content'],
    additionalProperties: false
  }
};

function registerSelfDevelopmentCapabilities(registry, agent, installerOptions = {}) {
  if (!registry || typeof registry.register !== 'function') throw new TypeError('Capability Registry tidak valid');
  if (!agent || typeof agent.stageProposal !== 'function') throw new TypeError('Self-development agent tidak valid');
  const runner = createSelfDevelopmentRunner({ agent });
  const installer = createSafeInstaller({ agent, ...installerOptions });

  registry.register({
    id: 'draft_feature_proposal',
    name: 'Buat proposal fitur Rey',
    description: 'Menyimpan rancangan perubahan kode sebagai proposal terpisah untuk ditinjau. Tidak mengubah atau menjalankan kode aplikasi.',
    parameters: {
      type: 'object',
      properties: {
        summary: { type: 'string', minLength: 1, maxLength: 4000 },
        files: proposalFiles
      },
      required: ['summary', 'files'],
      additionalProperties: false
    }
  }, ({ summary, files }) => agent.stageProposal({ summary, files }));

  registry.register({
    id: 'list_feature_proposals',
    name: 'Daftar proposal pengembangan Rey',
    description: 'Melihat daftar rancangan fitur yang menunggu tinjauan.',
    parameters: noArgs
  }, () => agent.listProposals());

  registry.register({
    id: 'read_feature_proposal',
    name: 'Baca proposal pengembangan Rey',
    description: 'Membaca isi rancangan kode tertentu tanpa menerapkannya.',
    parameters: proposalId
  }, ({ id }) => agent.getProposal(id));

  registry.register({
    id: 'check_feature_proposal',
    name: 'Periksa sintaks proposal fitur Rey',
    description: 'Memeriksa sintaks JavaScript dan format JSON proposal di proses Node.js terpisah. Kode proposal tidak dijalankan, tidak dipasang, dan tidak mengubah aplikasi.',
    parameters: proposalId
  }, ({ id }) => runner.checkProposal(id));

  const backgroundWorkspace = installerOptions.backgroundWorkspace;
  if (backgroundWorkspace) {
    registry.register({
      id: 'start_background_feature_check',
      name: 'Jalankan pemeriksaan fitur di background',
      description: 'Memasukkan pemeriksaan sintaks proposal ke antrean worker terpisah. Rey tetap bisa merespons saat tugas berjalan.',
      parameters: proposalId
    }, ({ id }) => backgroundWorkspace.submitProposalCheck(id));

    registry.register({
      id: 'get_background_job_status',
      name: 'Periksa status pekerjaan background',
      description: 'Melihat status, hasil, atau kegagalan satu pekerjaan background berdasarkan ID pekerjaan.',
      parameters: {
        type: 'object',
        properties: { jobId: { type: 'string', minLength: 36, maxLength: 36, pattern: '^[0-9a-f-]{36}
    name: 'Pasang proposal fitur Rey',
    description: 'Memasang proposal ke direktori fitur terisolasi setelah persetujuan pengguna. Hanya path features/ dan ekstensi yang diizinkan; membuat backup. Fitur belum otomatis diaktifkan.',
    parameters: proposalId,
    requiresConfirmation: true
  }, ({ id }) => installer.installProposal(id));

  registry.register({
    id: 'rollback_feature_install',
    name: 'Batalkan pemasangan fitur Rey',
    description: 'Mengembalikan file dari backup transaksi pemasangan. Hanya berjalan setelah persetujuan pengguna dan menolak file yang telah berubah sejak pemasangan.',
    parameters: transactionId,
    requiresConfirmation: true
  }, ({ transactionId: id }) => installer.rollback(id));

  registry.register({
    id: 'discard_feature_proposal',
    name: 'Hapus proposal pengembangan Rey',
    description: 'Menghapus satu proposal rancangan yang dipilih pengguna.',
    parameters: proposalId,
    requiresConfirmation: true
  }, ({ id }) => agent.discardProposal(id));

  return true;
}

module.exports = { registerSelfDevelopmentCapabilities };
 } },
        required: ['jobId'],
        additionalProperties: false
      }
    }, ({ jobId }) => backgroundWorkspace.getJob(jobId));
  }

  registry.register({
    id: 'install_feature_proposal',
    name: 'Pasang proposal fitur Rey',
    description: 'Memasang proposal ke direktori fitur terisolasi setelah persetujuan pengguna. Hanya path features/ dan ekstensi yang diizinkan; membuat backup. Fitur belum otomatis diaktifkan.',
    parameters: proposalId,
    requiresConfirmation: true
  }, ({ id }) => installer.installProposal(id));

  registry.register({
    id: 'rollback_feature_install',
    name: 'Batalkan pemasangan fitur Rey',
    description: 'Mengembalikan file dari backup transaksi pemasangan. Hanya berjalan setelah persetujuan pengguna dan menolak file yang telah berubah sejak pemasangan.',
    parameters: transactionId,
    requiresConfirmation: true
  }, ({ transactionId: id }) => installer.rollback(id));

  registry.register({
    id: 'discard_feature_proposal',
    name: 'Hapus proposal pengembangan Rey',
    description: 'Menghapus satu proposal rancangan yang dipilih pengguna.',
    parameters: proposalId,
    requiresConfirmation: true
  }, ({ id }) => agent.discardProposal(id));

  return true;
}

module.exports = { registerSelfDevelopmentCapabilities };
