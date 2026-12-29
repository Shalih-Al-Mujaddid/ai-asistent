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

  function register(definition, handler, dynamic = false) {
    if (!definition || typeof definition.id !== 'string' || !/^[a-z][a-z0-9_]{1,63}$/.test(definition.id)) {
      throw new TypeError('ID kemampuan tidak valid');
    }
    if (entries.has(definition.id)) throw new Error('Kemampuan sudah terdaftar: ' + definition.id);
    if (typeof handler !== 'function') throw new TypeError('Handler kemampuan harus berupa fungsi');
    const parameters = definition.parameters || { type: 'object', properties: {}, additionalProperties: false };
    if (parameters.type !== 'object' || !parameters.properties || typeof parameters.properties !== 'object' || Array.isArray(parameters.properties)) {
      throw new TypeError('Parameter kemampuan harus berupa object schema');
    }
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
