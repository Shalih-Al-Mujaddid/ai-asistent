'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createExternalUrlOpener } = require('../external-url');

test('opens only HTTPS URLs on explicitly allowed hosts', async () => {
  const opened = [];
  const openExternal = createExternalUrlOpener({ openExternal: async url => { opened.push(url); return 'opened'; } }, ['auth.example.com']);
  assert.equal(await openExternal('https://auth.example.com/oauth?provider=google'), 'opened');
  assert.deepEqual(opened, ['https://auth.example.com/oauth?provider=google']);
  assert.throws(() => openExternal('javascript:alert(1)'), /HTTPS/);
  assert.throws(() => openExternal('https://evil.example/path'), /diizinkan/);
  assert.throws(() => openExternal('https://user:pass@auth.example.com/path'), /diizinkan/);
});
