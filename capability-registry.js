'use strict';

/**
 * Capability Registry
 * Stores explicit, allowlisted capabilities and validates every invocation.
 * Handlers are registered by trusted application code, never by model output.
 */
function createCapabilityRegistry(){
  const entries=new Map();

  function validateValue(value,schema,path){
    if(schema.type==='string'){
      if(typeof value!=='string')throw new TypeError(path+' harus berupa teks');
      if(schema.minLength!==undefined&&value.length<schema.minLength)throw new RangeError(path+' terlalu pendek');
      if(schema.maxLength&&value.length>schema.maxLength)throw new RangeError(path+' terlalu panjang');
      if(schema.enum&&!schema.enum.includes(value))throw new TypeError(path+' bukan pilihan yang diizinkan');
      if(schema.pattern&&!new RegExp(schema.pattern).test(value))throw new TypeError(path+' memiliki format tidak valid');
      return;
    }
    if(schema.type==='number'){
      if(typeof value!=='number'||!Number.isFinite(value))throw new TypeError(path+' harus berupa angka valid');
      if(schema.minimum!==undefined&&value<schema.minimum)throw new RangeError(path+' di bawah batas minimum');
      if(schema.maximum!==undefined&&value>schema.maximum)throw new RangeError(path+' melebihi batas maksimum');
      return;
    }
    if(schema.type==='boolean'){
      if(typeof value!=='boolean')throw new TypeError(path+' harus berupa boolean');
      return;
    }
    if(schema.type==='array'){
      if(!Array.isArray(value))throw new TypeError(path+' harus berupa daftar');
      if(schema.minItems!==undefined&&value.length<schema.minItems)throw new RangeError(path+' kurang dari jumlah minimum');
      if(schema.maxItems!==undefined&&value.length>schema.maxItems)throw new RangeError(path+' melebihi jumlah maksimum');
      if(!schema.items)throw new TypeError('Schema item tidak tersedia untuk '+path);
      value.forEach((item,index)=>validateValue(item,schema.items,path+'['+index+']'));
      return;
    }
    if(schema.type==='object'){
      if(!value||typeof value!=='object'||Array.isArray(value))throw new TypeError(path+' harus berupa objek');
      validateArguments(value,schema,path);
      return;
    }
    throw new TypeError('Tipe schema tidak didukung untuk '+path);
  }

  function validateArguments(args,parameters){
    if(!args||typeof args!=='object'||Array.isArray(args))throw new TypeError('Argumen kemampuan harus berupa objek');
    const properties=parameters.properties||{};
    for(const key of parameters.required||[]){
      if(!Object.hasOwn(args,key))throw new TypeError('Parameter wajib belum diisi: '+key);
    }
    if(parameters.additionalProperties!==true){
      for(const key of Object.keys(args)){
        if(!Object.hasOwn(properties,key))throw new TypeError('Parameter tidak dikenal: '+key);
      }
    }
    for(const [key,value] of Object.entries(args)){
      if(properties[key])validateValue(value,properties[key],key);
    }
  }

  function register(definition,handler){
    if(!definition||typeof definition.id!=='string'||!/^[a-z][a-z0-9_]{1,63}$/.test(definition.id))throw new TypeError('ID kemampuan tidak valid');
    if(entries.has(definition.id))throw new Error('Kemampuan sudah terdaftar: '+definition.id);
    if(typeof handler!=='function')throw new TypeError('Handler kemampuan harus berupa fungsi');
    const safe={
      id:definition.id,
      name:String(definition.name||definition.id).slice(0,80),
      description:String(definition.description||'').slice(0,500),
      parameters:definition.parameters||{type:'object',properties:{},additionalProperties:false},
      permission:definition.permission||'none',
      requiresConfirmation:definition.requiresConfirmation===true
    };
    if(safe.parameters.type!=='object')throw new TypeError('Parameter kemampuan harus berupa object schema');
    entries.set(safe.id,{definition:safe,handler});
    return safe.id;
  }

  function list(){
    return [...entries.values()].map(({definition})=>JSON.parse(JSON.stringify(definition)));
  }

  function get(id){
    const item=entries.get(id);
    return item?JSON.parse(JSON.stringify(item.definition)):null;
  }

  async function execute(id,args={},options={}){
    const item=entries.get(id);
    if(!item)throw new Error('Kemampuan tidak ditemukan: '+String(id));
    validateArguments(args,item.definition.parameters);
    if(item.definition.requiresConfirmation&&options.confirmed!==true){
      const error=new Error('Kemampuan ini membutuhkan persetujuan pengguna');
      error.code='CONFIRMATION_REQUIRED';
      error.capability=id;
      throw error;
    }
    return item.handler(Object.freeze({...args}));
  }

  return Object.freeze({register,list,get,execute,has:id=>entries.has(id)});
}

module.exports={createCapabilityRegistry};
