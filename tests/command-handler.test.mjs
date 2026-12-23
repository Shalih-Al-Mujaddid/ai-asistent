import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../command-handler.js';

function harness() {
  const calls = [];
  const replies = [];
  const r = {
    call: async (name, arg) => { calls.push({ name, arg }); return true; },
    action: async (before, fn, after) => {
      replies.push({ before, after });
      await fn();
      return after;
    },
    setVoice: value => { calls.push({ name: 'setVoice', arg: value }); },
    swap: () => true,
    scale: value => { calls.push({ name: 'scale', arg: value }); },
    silence: () => true,
    hide: () => true,
    appear: () => true,
    reset: () => true,
    eye: value => { calls.push({ name: 'eye', arg: value }); },
    remind: (...args) => { calls.push({ name: 'remind', arg: args }); }
  };
  return { handler: createHandler(r), calls, replies };
}

test('opens YouTube from casual Indonesian with wake word and typo alias', async () => {
  const h = harness();
  await h.handler('oi bukain yutub');
  assert.deepEqual(h.calls, [{ name: 'browserUrl', arg: 'https://www.youtube.com' }]);
});

test('searches a phrase directly on YouTube', async () => {
  const h = harness();
  await h.handler('cari multo di youtube');
  assert.equal(h.calls[0].name, 'browserUrl');
  assert.equal(h.calls[0].arg, 'https://www.youtube.com/results?search_query=multo');
});

test('opens a new tab through the browser controller', async () => {
  const h = harness();
  await h.handler('buka tab baru');
  assert.deepEqual(h.calls, [{ name: 'browserTab', arg: undefined }]);
});

test('understands YouTube search followed by play request without claiming playback', async () => {
  const h = harness();
  await h.handler('buka youtube dan cari multo lalu putarkan');
  assert.equal(h.calls[0].name, 'browserUrl');
  assert.match(h.calls[0].arg, /youtube\.com\/results\?search_query=multo/);
  assert.match(h.replies[0].after, /pilih video pertama/i);
});

test('returns false for text that is not a supported local command', () => {
  const h = harness();
  assert.equal(h.handler('bagaimana kabarmu hari ini'), false);
});

test('rejects empty search without invoking the browser', () => {
  const h = harness();
  assert.equal(h.handler('cari'), false);
  assert.deepEqual(h.calls, []);
});

test('opens only an allowlisted Windows app from natural Indonesian', async () => {
  const h = harness();
  await h.handler('oi buka kalkulator');
  assert.deepEqual(h.calls, [{ name: 'openApp', arg: 'calc' }]);
});

test('maps volume commands to Windows media keys', async () => {
  const h = harness();
  await h.handler('volume naik');
  assert.deepEqual(h.calls, [{ name: 'systemAction', arg: 'up' }]);
});

test('maps screenshot request to local screenshot action', async () => {
  const h = harness();
  await h.handler('ambil screenshot');
  assert.deepEqual(h.calls, [{ name: 'systemAction', arg: 'screenshot' }]);
});
