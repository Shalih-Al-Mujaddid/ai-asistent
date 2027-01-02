'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createCharacterStateStore } = require('../src/character/character-state');
const { CHANNEL, createCharacterBroadcaster } = require('../src/character/character-broadcaster');

function fakeWindow() {
  const messages = [];
  return {
    messages,
    isDestroyed: () => false,
    webContents: { isDestroyed: () => false, send: (channel, state) => messages.push({ channel, state }) }
  };
}

test('broadcasts state changes to both independent renderers', () => {
  const store = createCharacterStateStore();
  const main = fakeWindow();
  const companion = fakeWindow();
  const bridge = createCharacterBroadcaster(store, () => [main, companion]);
  store.setState({ expression: 'happy' });
  for (const target of [main, companion]) {
    assert.equal(target.messages.length, 1);
    assert.equal(target.messages[0].channel, CHANNEL);
    assert.equal(target.messages[0].state.expression, 'happy');
  }
  bridge.dispose();
});

test('sync sends the current snapshot to a newly opened renderer', () => {
  const store = createCharacterStateStore({ motion: 'thinking' });
  const bridge = createCharacterBroadcaster(store, () => []);
  const companion = fakeWindow();
  assert.equal(bridge.sync(companion), true);
  assert.equal(companion.messages[0].state.motion, 'thinking');
  bridge.dispose();
});

test('does not send to destroyed windows', () => {
  const store = createCharacterStateStore();
  const bridge = createCharacterBroadcaster(store, () => [{ isDestroyed: () => true }]);
  assert.doesNotThrow(() => store.setState({ expression: 'relaxed' }));
  bridge.dispose();
});
