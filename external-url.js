'use strict';

function createExternalUrlOpener(shell, allowedHosts = []) {
  if (!shell || typeof shell.openExternal !== 'function') throw new TypeError('External URL handler tidak valid');
  const hosts = new Set(allowedHosts.map(host => String(host).toLowerCase()));
  return url => {
    if (typeof url !== 'string' || url.length > 2048) throw new TypeError('URL eksternal tidak valid');
    let parsed;
    try { parsed = new URL(url); } catch { throw new TypeError('URL eksternal tidak valid'); }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password ||
        parsed.port && parsed.port !== '443' || !hosts.has(parsed.hostname.toLowerCase())) {
      throw new Error('Alamat eksternal tidak termasuk domain HTTPS yang diizinkan');
    }
    return shell.openExternal(parsed.href);
  };
}

module.exports = { createExternalUrlOpener };
