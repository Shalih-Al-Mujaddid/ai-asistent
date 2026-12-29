'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MAX_FEATURES = 50;
const MAX_MANIFEST_BYTES = 32 * 1024;
const MAX_STEPS = 10;
const EMPTY_SCHEMA = { type: 'object', properties: {}, additionalProperties: false };

function sampleFor(schema) {
  if (schema.type === 'string') return schema.enum?.[0] ?? 'x'.repeat(Math.max(1, schema.minLength || 1));
  if (schema.type === 'number') return schema.minimum ?? 0;
  if (schema.type === 'integer') return schema.minimum ?? 0;
  if (schema.type === 'boolean') return false;
  if (schema.type === 'array') return Array.from({ length: schema.minItems || 0 }, () => sampleFor(schema.items));
  if (schema.type === 'object') {
    const value = {};
    for (const key of schema.required || []) value[key] = sampleFor(schema.properties?.[key] || {});
    return value;
  }
  throw new TypeError('Tipe schema input tidak didukung');
}

function createInstalledFeatureLoader({ registry, featuresDir } = {}) {
  if (!registry || typeof registry.registerDynamic !== 'function' ||
      typeof registry.unregisterDynamic !== 'function' || typeof registry.validate !== 'function') {
    throw new TypeError('Capability Registry tidak mendukung fitur dinamis');
  }
  if (typeof featuresDir !== 'string' || !featuresDir.trim()) throw new TypeError('Direktori fitur wajib diisi');

  const root = path.resolve(featuresDir);
  let activeIds = [];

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
      const manifest = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      manifests.push({ fileName: entry.name, manifest });
    }
    return manifests;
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
    if (parameters.type !== 'object' || !parameters.properties || typeof parameters.properties !== 'object' || Array.isArray(parameters.properties) || parameters.additionalProperties !== false) {
      throw new Error('Schema parameter fitur harus berupa object dengan additionalProperties=false: ' + fileName);
    }
    const steps = manifest.steps.map((step, index) => {
      if (!step || typeof step !== 'object' || Array.isArray(step) ||
          Object.keys(step).some(key => !['capability', 'arguments'].includes(key)) ||
          typeof step.capability !== 'string' || !step.arguments || typeof step.arguments !== 'object' || Array.isArray(step.arguments)) {
        throw new Error('Langkah fitur tidak valid: ' + fileName + ' #' + (index + 1));
      }
      if (step.capability.startsWith('custom_')) throw new Error('Fitur dinamis tidak boleh memanggil fitur dinamis lain');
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

  function reload() {
    const prepared = readManifests().map(prepare);
    const ids = prepared.map(item => item.definition.id);
    if (new Set(ids).size !== ids.length) throw new Error('ID fitur dinamis duplikat');
    for (const id of ids) {
      if (registry.has(id) && !activeIds.includes(id)) throw new Error('ID fitur bertabrakan dengan kemampuan lain: ' + id);
    }

    const nextHandlers = prepared.map(item => ({
      definition: item.definition,
      handler: async (args, context) => {
        const results = [];
        for (const step of item.steps) {
          const mappedArgs = {};
          for (const [key, value] of Object.entries(step.arguments)) {
            if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 1 && typeof value.$input === 'string') {
              if (!Object.hasOwn(args, value.$input)) throw new Error('Input fitur tidak tersedia: ' + value.$input);
              mappedArgs[key] = args[value.$input];
            } else {
              mappedArgs[key] = value;
            }
          }
          const result = await registry.execute(step.capability, mappedArgs, { confirmed: context.confirmed });
          results.push({ capability: step.capability, result: result ?? null });
        }
        return { feature: item.definition.id, completedSteps: results.length, results };
      }
    }));

    for (const id of activeIds) registry.unregisterDynamic(id);
    const registered = [];
    try {
      for (const item of nextHandlers) {
        registry.registerDynamic(item.definition, item.handler);
        registered.push(item.definition.id);
      }
    } catch (error) {
      for (const id of registered) registry.unregisterDynamic(id);
      throw error;
    }
    activeIds = registered;
    return { status: 'activated', count: activeIds.length, features: activeIds.map(id => registry.get(id)) };
  }

  return Object.freeze({
    reload,
    list: () => activeIds.map(id => registry.get(id)).filter(Boolean)
  });
}

module.exports = { createInstalledFeatureLoader };
