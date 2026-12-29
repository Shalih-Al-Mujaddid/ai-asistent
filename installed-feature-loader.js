'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MAX_FEATURES = 50;
const MAX_MANIFEST_BYTES = 32 * 1024;
const MAX_STEPS = 10;
const EMPTY_SCHEMA = { type: 'object', properties: {}, additionalProperties: false };
const BLOCKED_CAPABILITIES = new Set([
  'draft_feature_proposal', 'list_feature_proposals', 'read_feature_proposal', 'check_feature_proposal',
  'start_background_feature_check', 'get_background_job_status', 'list_background_jobs',
  'install_feature_proposal', 'rollback_feature_install', 'discard_feature_proposal',
  'list_installed_features', 'activate_installed_feature', 'deactivate_installed_feature', 'reload_installed_features'
]);

function sampleFor(schema) {
  if (schema.type === 'string') return schema.enum?.[0] ?? 'x'.repeat(Math.max(1, schema.minLength || 1));
  if (schema.type === 'number' || schema.type === 'integer') return schema.minimum ?? 0;
  if (schema.type === 'boolean') return false;
  if (schema.type === 'array') return Array.from({ length: schema.minItems || 0 }, () => sampleFor(schema.items));
  if (schema.type === 'object') {
    const value = {};
    for (const key of schema.required || []) value[key] = sampleFor(schema.properties?.[key] || {});
    return value;
  }
  throw new TypeError('Tipe schema input tidak didukung');
}

function validateDeclarativeSchema(schema, depth = 0) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema) || depth > 6) throw new Error('Schema fitur deklaratif tidak valid atau terlalu dalam');
  if (schema.pattern !== undefined) throw new Error('Pattern regex tidak diizinkan pada schema fitur buatan AI');
  if ((schema.minLength ?? 0) > 4096 || (schema.maxLength ?? 4096) > 4096) throw new Error('Batas panjang input fitur maksimal 4096 karakter');
  if ((schema.minItems ?? 0) > 20 || (schema.maxItems ?? 0) > 20) throw new Error('Daftar input fitur maksimal 20 item');
  if (schema.type === 'object') {
    const properties = schema.properties || {};
    if (Object.keys(properties).length > 32) throw new Error('Schema fitur maksimal 32 parameter per objek');
    for (const child of Object.values(properties)) validateDeclarativeSchema(child, depth + 1);
  } else if (schema.type === 'array') {
    validateDeclarativeSchema(schema.items, depth + 1);
  }
}

function createInstalledFeatureLoader({ registry, featuresDir, statePath } = {}) {
  if (!registry || typeof registry.registerDynamic !== 'function' ||
      typeof registry.unregisterDynamic !== 'function' || typeof registry.validate !== 'function') {
    throw new TypeError('Capability Registry tidak mendukung fitur dinamis');
  }
  if (typeof featuresDir !== 'string' || !featuresDir.trim()) throw new TypeError('Direktori fitur wajib diisi');
  if (typeof statePath !== 'string' || !statePath.trim()) throw new TypeError('Lokasi status aktivasi wajib diisi');

  const root = path.resolve(featuresDir);
  const activationFile = path.resolve(statePath);
  let activeIds = [];
  let activeHandlers = [];

  function readState() {
    if (!fs.existsSync(activationFile)) return [];
    const stat = fs.lstatSync(activationFile);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 8192) throw new Error('File status aktivasi tidak aman');
    const state = JSON.parse(fs.readFileSync(activationFile, 'utf8'));
    if (state.version !== 1 || !Array.isArray(state.active) || state.active.length > MAX_FEATURES ||
        state.active.some(id => typeof id !== 'string' || !/^custom_[a-z0-9_]{2,56}$/.test(id)) ||
        new Set(state.active).size !== state.active.length) {
      throw new Error('File status aktivasi tidak valid');
    }
    return state.active;
  }

  function writeState(ids) {
    fs.mkdirSync(path.dirname(activationFile), { recursive: true });
    const temporary = activationFile + '.tmp-' + process.pid;
    try {
      fs.writeFileSync(temporary, JSON.stringify({ version: 1, active: ids }, null, 2), { encoding: 'utf8', flag: 'w', mode: 0o600 });
      fs.renameSync(temporary, activationFile);
    } finally {
      if (fs.existsSync(temporary)) fs.rmSync(temporary, { force: true });
    }
  }

  function readManifests() {
    if (!fs.existsSync(root)) return [];
    const rootStat = fs.lstatSync(root);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error('Direktori fitur bukan direktori biasa');
    const entries = fs.readdirSync(root, { withFileTypes: true });
    const jsonFiles = entries.filter(entry => entry.name.toLowerCase().endsWith('.json'));
    if (jsonFiles.length > MAX_FEATURES) throw new Error('Jumlah fitur terpasang melebihi batas');
    const manifests = [];
    for (const entry of jsonFiles) {
      if (!entry.isFile() || entry.isSymbolicLink() || !/^[a-z0-9][a-z0-9_-]{0,55}\.json$/i.test(entry.name)) {
        throw new Error('File fitur tidak aman: ' + entry.name);
      }
      const filePath = path.join(root, entry.name);
      const stat = fs.lstatSync(filePath);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_MANIFEST_BYTES) {
        throw new Error('Ukuran atau tipe file fitur tidak diizinkan: ' + entry.name);
      }
      manifests.push({ fileName: entry.name, manifest: JSON.parse(fs.readFileSync(filePath, 'utf8')) });
    }
    return manifests;
  }

  function readManifestById(id) {
    if (typeof id !== 'string' || !/^custom_[a-z0-9_]{2,56}$/.test(id)) throw new TypeError('ID fitur tidak valid');
    if (!fs.existsSync(root)) throw new Error('Fitur yang diaktifkan tidak ditemukan: ' + id);
    const rootStat = fs.lstatSync(root);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error('Direktori fitur bukan direktori biasa');
    const fileName = id.slice('custom_'.length) + '.json';
    const filePath = path.join(root, fileName);
    const stat = fs.lstatSync(filePath);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_MANIFEST_BYTES) throw new Error('File fitur tidak aman: ' + fileName);
    return { fileName, manifest: JSON.parse(fs.readFileSync(filePath, 'utf8')) };
  }

  function prepare({ fileName, manifest }) {
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) throw new TypeError('Manifest fitur harus berupa objek');
    const allowedKeys = new Set(['version', 'id', 'name', 'description', 'parameters', 'steps']);
    if (Object.keys(manifest).some(key => !allowedKeys.has(key))) throw new Error('Manifest berisi properti yang tidak diizinkan: ' + fileName);
    if (manifest.version !== 1) throw new Error('Versi manifest tidak didukung: ' + fileName);
    if (typeof manifest.id !== 'string' || !/^custom_[a-z0-9_]{2,56}$/.test(manifest.id)) throw new Error('ID fitur dinamis tidak valid: ' + fileName);
    if (fileName !== manifest.id.slice('custom_'.length) + '.json') throw new Error('Nama file harus cocok dengan ID fitur: ' + fileName);
    if (typeof manifest.name !== 'string' || !manifest.name.trim() || manifest.name.length > 80) throw new Error('Nama fitur tidak valid: ' + fileName);
    if (typeof manifest.description !== 'string' || !manifest.description.trim() || manifest.description.length > 500) throw new Error('Deskripsi fitur tidak valid: ' + fileName);
    if (!Array.isArray(manifest.steps) || manifest.steps.length < 1 || manifest.steps.length > MAX_STEPS) throw new Error('Jumlah langkah fitur tidak valid: ' + fileName);

    const parameters = manifest.parameters || EMPTY_SCHEMA;
    if (parameters.type !== 'object' || !parameters.properties || typeof parameters.properties !== 'object' ||
        Array.isArray(parameters.properties) || parameters.additionalProperties !== false) {
      throw new Error('Schema parameter fitur harus berupa object dengan additionalProperties=false: ' + fileName);
    }
    validateDeclarativeSchema(parameters);
    const steps = manifest.steps.map((step, index) => {
      if (!step || typeof step !== 'object' || Array.isArray(step) ||
          Object.keys(step).some(key => !['capability', 'arguments'].includes(key)) ||
          typeof step.capability !== 'string' || !step.arguments || typeof step.arguments !== 'object' || Array.isArray(step.arguments)) {
        throw new Error('Langkah fitur tidak valid: ' + fileName + ' #' + (index + 1));
      }
      if (step.capability.startsWith('custom_')) throw new Error('Fitur dinamis tidak boleh memanggil fitur dinamis lain');
      if (BLOCKED_CAPABILITIES.has(step.capability)) throw new Error('Fitur deklaratif tidak boleh memanggil alat pengembangan internal: ' + step.capability);
      const definition = registry.get(step.capability);
      if (!definition) throw new Error('Kemampuan dasar tidak ditemukan: ' + step.capability);
      const validationArguments = {};
      for (const [key, value] of Object.entries(step.arguments)) {
        if (value && typeof value === 'object' && !Array.isArray(value) && Object.hasOwn(value, '$input')) {
          if (Object.keys(value).length !== 1 || typeof value.$input !== 'string' ||
              !Object.hasOwn(parameters.properties, value.$input)) {
            throw new Error('Referensi input fitur tidak valid: ' + value.$input);
          }
          const targetSchema = definition.parameters.properties?.[key];
          const inputSchema = parameters.properties[value.$input];
          if (!targetSchema || targetSchema.type !== inputSchema.type) {
            throw new Error('Tipe input fitur tidak cocok untuk parameter ' + key);
          }
          validationArguments[key] = sampleFor(inputSchema);
        } else {
          validationArguments[key] = value;
        }
      }
      registry.validate(step.capability, validationArguments);
      return { capability: step.capability, arguments: JSON.parse(JSON.stringify(step.arguments)), definition };
    });
    const requiresConfirmation = steps.some(step => step.definition.requiresConfirmation || step.definition.permission !== 'none');
    return {
      definition: {
        id: manifest.id,
        name: manifest.name.trim(),
        description: manifest.description.trim(),
        parameters: JSON.parse(JSON.stringify(parameters)),
        requiresConfirmation
      },
      steps
    };
  }

  function buildHandlers(ids) {
    const selected = ids.map(id => prepare(readManifestById(id)));
    if (new Set(ids).size !== ids.length) throw new Error('ID fitur dinamis duplikat');
    for (const id of ids) {
      if (registry.has(id) && !activeIds.includes(id)) throw new Error('ID fitur bertabrakan dengan kemampuan lain: ' + id);
    }
    return selected.map(item => ({
      definition: item.definition,
      handler: async (args, context) => {
        const results = [];
        for (const step of item.steps) {
          const mappedArgs = {};
          for (const [key, value] of Object.entries(step.arguments)) {
            if (value && typeof value === 'object' && !Array.isArray(value) && Object.hasOwn(value, '$input')) {
              if (!Object.hasOwn(args, value.$input)) throw new Error('Input fitur tidak tersedia: ' + value.$input);
              mappedArgs[key] = args[value.$input];
            } else {
              mappedArgs[key] = value;
            }
          }
          try {
            const result = await registry.execute(step.capability, mappedArgs, { confirmed: context.confirmed });
            results.push({ capability: step.capability, result: result ?? null });
          } catch (error) {
            if (error.code === 'CONFIRMATION_REQUIRED') throw error;
            return {
              feature: item.definition.id,
              status: 'partial_failure',
              completedSteps: results.length,
              failedCapability: step.capability,
              error: String(error.message || error).slice(0, 400),
              results
            };
          }
        }
        return { feature: item.definition.id, status: 'completed', completedSteps: results.length, results };
      }
    }));
  }

  function apply(ids) {
    const nextHandlers = buildHandlers(ids);
    const previousIds = [...activeIds];
    const previousHandlers = [...activeHandlers];
    const registered = [];
    for (const id of previousIds) registry.unregisterDynamic(id);
    try {
      for (const item of nextHandlers) {
        registry.registerDynamic(item.definition, item.handler);
        registered.push(item.definition.id);
      }
    } catch (error) {
      for (const id of registered) registry.unregisterDynamic(id);
      for (const item of previousHandlers) registry.registerDynamic(item.definition, item.handler);
      activeIds = previousIds;
      activeHandlers = previousHandlers;
      throw error;
    }
    activeIds = registered;
    activeHandlers = nextHandlers;
    return { status: 'activated', count: activeIds.length, features: activeIds.map(id => registry.get(id)) };
  }

  function reload() {
    const desired = readState();
    const validIds = desired.filter(id => fs.existsSync(path.join(root, id.slice('custom_'.length) + '.json')));
    const result = apply(validIds);
    if (validIds.length !== desired.length) writeState(validIds);
    return { ...result, removedMissing: desired.length - validIds.length };
  }

  function activate(featureId) {
    if (typeof featureId !== 'string' || !/^custom_[a-z0-9_]{2,56}$/.test(featureId)) throw new TypeError('ID fitur tidak valid');
    const desired = readState();
    if (!desired.includes(featureId)) desired.push(featureId);
    if (desired.length > MAX_FEATURES) throw new Error('Jumlah fitur aktif melebihi batas');
    const result = apply(desired);
    try {
      writeState(desired);
      return result;
    } catch (error) {
      apply(readState());
      throw new Error('Fitur gagal diaktifkan karena status tidak dapat disimpan: ' + error.message);
    }
  }

  function deactivate(featureId) {
    const previous = readState();
    const desired = previous.filter(id => id !== featureId);
    const result = apply(desired);
    try {
      writeState(desired);
      return { ...result, deactivated: featureId };
    } catch (error) {
      apply(previous);
      throw error;
    }
  }

  function listInstalled() {
    if (!fs.existsSync(root)) return [];
    const stat = fs.lstatSync(root);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Direktori fitur bukan direktori biasa');
    return fs.readdirSync(root, { withFileTypes: true })
      .filter(entry => entry.name.toLowerCase().endsWith('.json'))
      .map(entry => {
        try {
          if (!entry.isFile() || entry.isSymbolicLink()) throw new Error('File bukan file biasa');
          const filePath = path.join(root, entry.name);
          const fileStat = fs.lstatSync(filePath);
          if (fileStat.size > MAX_MANIFEST_BYTES) throw new Error('Ukuran file melebihi batas');
          const manifest = JSON.parse(fs.readFileSync(filePath, 'utf8'));
          return {
            id: typeof manifest.id === 'string' ? manifest.id : null,
            name: typeof manifest.name === 'string' ? manifest.name : entry.name,
            file: entry.name,
            active: activeIds.includes(manifest.id)
          };
        } catch (error) {
          return { id: null, name: entry.name, file: entry.name, active: false, error: String(error.message).slice(0, 200) };
        }
      });
  }

  return Object.freeze({ reload, activate, deactivate, listInstalled, listActive: () => activeIds.map(id => registry.get(id)).filter(Boolean) });
}

module.exports = { createInstalledFeatureLoader };
