'use strict';

/**
 * Capability Registry
 * Stores explicit, allowlisted capabilities and validates every invocation.
 * Model output never supplies executable handlers.
 */
function createCapabilityRegistry() {
  const entries = new Map();

  function validateValue(value, schema, location) {
    if (schema.type === 'string') {
      if (typeof value !== 'string') throw new TypeError(location + ' harus berupa teks');
      if (schema.minLength !== undefined && value.length < schema.minLength) throw new RangeError(location + ' terlalu pendek');
      if (schema.maxLength !== undefined && value.length > schema.maxLength) throw new RangeError(location + ' terlalu panjang');
      if (schema.enum && !schema.enum.includes(value)) throw new TypeError(location + ' bukan pilihan yang diizinkan');
      if (schema.pattern && !new RegExp(schema.pattern).test(value)) throw new TypeError(location + ' memiliki format tidak valid');
      return;
    }
    if (schema.type === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError(location + ' harus berupa angka valid');
      if (schema.minimum !== undefined && value < schema.minimum) throw new RangeError(location + ' di bawah batas minimum');
      if (schema.maximum !== undefined && value > schema.maximum) throw new RangeError(location + ' melebihi batas maksimum');
      return;
    }
    if (schema.type === 'integer') {
      if (!Number.isSafeInteger(value)) throw new TypeError(location + ' harus berupa bilangan bulat');
      if (schema.minimum !== undefined && value < schema.minimum) throw new RangeError(location + ' di bawah batas minimum');
      if (schema.maximum !== undefined && value > schema.maximum) throw new RangeError(location + ' melebihi batas maksimum');
      return;
    }
    if (schema.type === 'boolean') {
      if (typeof value !== 'boolean') throw new TypeError(location + ' harus berupa boolean');
      return;
    }
    if (schema.type === 'array') {
      if (!Array.isArray(value)) throw new TypeError(location + ' harus berupa daftar');
      if (schema.minItems !== undefined && value.length < schema.minItems) throw new RangeError(location + ' kurang dari jumlah minimum');
      if (schema.maxItems !== undefined && value.length > schema.maxItems) throw new RangeError(location + ' melebihi jumlah maksimum');
      if (!schema.items) throw new TypeError('Schema item tidak tersedia untuk ' + location);
      value.forEach((item, index) => validateValue(item, schema.items, location + '[' + index + ']'));
      return;
    }
    if (schema.type === 'object') {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(location + ' harus berupa objek');
      validateArguments(value, schema, location);
      return;
    }
    throw new TypeError('Tipe schema tidak didukung untuk ' + location);
  }

  function validateArguments(args, parameters, prefix = 'argumen') {
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new TypeError('Argumen kemampuan harus berupa objek');
    const properties = parameters.properties || {};
    for (const key of parameters.required || []) {
      if (!Object.hasOwn(args, key)) throw new TypeError('Parameter wajib belum diisi: ' + key);
    }
    if (parameters.additionalProperties !== true) {
      for (const key of Object.keys(args)) {
        if (!Object.hasOwn(properties, key)) throw new TypeError('Parameter tidak dikenal: ' + key);
      }
    }
    for (const [key, value] of Object.entries(args)) {
      if (properties[key]) validateValue(value, properties[key], prefix + '.' + key);
    }
  }

  function validateSchema(schema, location = 'schema', depth = 0) {
    if (!schema || typeof schema !== 'object' || Array.isArray(schema) || depth > 8) throw new TypeError('Schema tidak valid: ' + location);
    const allowed = new Set(['type', 'properties', 'required', 'additionalProperties', 'items', 'minItems', 'maxItems', 'minLength', 'maxLength', 'enum', 'pattern', 'minimum', 'maximum']);
    if (Object.keys(schema).some(key => !allowed.has(key))) throw new TypeError('Properti schema tidak didukung: ' + location);
    if (!['object', 'string', 'number', 'integer', 'boolean', 'array'].includes(schema.type)) throw new TypeError('Tipe schema tidak didukung: ' + location);
    if (schema.type === 'object') {
      if (!schema.properties || typeof schema.properties !== 'object' || Array.isArray(schema.properties)) throw new TypeError('Schema object harus memiliki properties: ' + location);
      if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== 'boolean') throw new TypeError('additionalProperties harus boolean: ' + location);
      if (schema.required !== undefined && (!Array.isArray(schema.required) || schema.required.some(key => typeof key !== 'string' || !Object.hasOwn(schema.properties, key)))) {
        throw new TypeError('Daftar required tidak valid: ' + location);
      }
      for (const [key, child] of Object.entries(schema.properties)) validateSchema(child, location + '.' + key, depth + 1);
    }
    if (schema.type === 'array') {
      if (!schema.items) throw new TypeError('Schema array harus memiliki items: ' + location);
      if (schema.minItems !== undefined && (!Number.isInteger(schema.minItems) || schema.minItems < 0)) throw new TypeError('minItems tidak valid: ' + location);
      if (schema.maxItems !== undefined && (!Number.isInteger(schema.maxItems) || schema.maxItems < 0)) throw new TypeError('maxItems tidak valid: ' + location);
      if (schema.minItems !== undefined && schema.maxItems !== undefined && schema.minItems > schema.maxItems) throw new TypeError('Batas item schema terbalik: ' + location);
      validateSchema(schema.items, location + '[]', depth + 1);
    }
    for (const key of ['minLength', 'maxLength']) {
      if (schema[key] !== undefined && (!Number.isInteger(schema[key]) || schema[key] < 0)) throw new TypeError(key + ' tidak valid: ' + location);
    }
    if (schema.minLength !== undefined && schema.maxLength !== undefined && schema.minLength > schema.maxLength) throw new TypeError('Batas panjang schema terbalik: ' + location);
    for (const key of ['minimum', 'maximum']) {
      if (schema[key] !== undefined && (typeof schema[key] !== 'number' || !Number.isFinite(schema[key]))) throw new TypeError(key + ' tidak valid: ' + location);
    }
    if (schema.minimum !== undefined && schema.maximum !== undefined && schema.minimum > schema.maximum) throw new TypeError('Batas angka schema terbalik: ' + location);
    if (schema.enum !== undefined && (!Array.isArray(schema.enum) || schema.enum.length > 100)) throw new TypeError('enum tidak valid: ' + location);
    if (schema.pattern !== undefined) {
      if (typeof schema.pattern !== 'string' || schema.pattern.length > 200) throw new TypeError('pattern tidak valid: ' + location);
      try { new RegExp(schema.pattern); } catch { throw new TypeError('pattern tidak valid: ' + location); }
    }
  }

  function register(definition, handler, dynamic = false) {
    if (!definition || typeof definition.id !== 'string' || !/^[a-z][a-z0-9_]{1,63}$/.test(definition.id)) {
      throw new TypeError('ID kemampuan tidak valid');
    }
    if (entries.has(definition.id)) throw new Error('Kemampuan sudah terdaftar: ' + definition.id);
    if (typeof handler !== 'function') throw new TypeError('Handler kemampuan harus berupa fungsi');
    const parameters = definition.parameters || { type: 'object', properties: {}, additionalProperties: false };
    validateSchema(parameters, 'parameters');
    if (parameters.type !== 'object') throw new TypeError('Parameter kemampuan harus berupa object schema');
    const safe = {
      id: definition.id,
      name: String(definition.name || definition.id).slice(0, 80),
      description: String(definition.description || '').slice(0, 500),
      parameters: JSON.parse(JSON.stringify(parameters)),
      permission: definition.permission || 'none',
      requiresConfirmation: definition.requiresConfirmation === true
    };
    entries.set(safe.id, { definition: safe, handler, dynamic });
    return safe.id;
  }

  function list() {
    return [...entries.values()].map(({ definition }) => JSON.parse(JSON.stringify(definition)));
  }

  function get(id) {
    const item = entries.get(id);
    return item ? JSON.parse(JSON.stringify(item.definition)) : null;
  }

  function validate(id, args = {}) {
    const item = entries.get(id);
    if (!item) throw new Error('Kemampuan tidak ditemukan: ' + String(id));
    validateArguments(args, item.definition.parameters);
    return true;
  }

  async function execute(id, args = {}, options = {}) {
    const item = entries.get(id);
    if (!item) throw new Error('Kemampuan tidak ditemukan: ' + String(id));
    validateArguments(args, item.definition.parameters);
    if (item.definition.requiresConfirmation && options.confirmed !== true) {
      const error = new Error('Kemampuan ini membutuhkan persetujuan pengguna');
      error.code = 'CONFIRMATION_REQUIRED';
      error.capability = id;
      throw error;
    }
    return item.handler(Object.freeze({ ...args }), Object.freeze({ confirmed: options.confirmed === true }));
  }

  function registerDynamic(definition, handler) {
    if (!definition || typeof definition.id !== 'string' || !definition.id.startsWith('custom_')) {
      throw new TypeError('ID fitur dinamis harus diawali custom_');
    }
    return register(definition, handler, true);
  }

  function unregisterDynamic(id) {
    const item = entries.get(id);
    if (!item || !item.dynamic) return false;
    entries.delete(id);
    return true;
  }

  return Object.freeze({ register, registerDynamic, unregisterDynamic, list, get, validate, execute, has: id => entries.has(id) });
}

module.exports = { createCapabilityRegistry };
