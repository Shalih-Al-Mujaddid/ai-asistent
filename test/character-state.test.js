'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeCharacterState, createCharacterStateStore } = require('../src/character/character-state');

test('normalizes unknown motion and expression to safe defaults', () => {
  const state = normalizeCharacterState({ motion: 'run-any-shell', expression: 'invented' });
  assert.equal(state.motion, 'idle');
  assert.equal(state.expression, 'neutral');
});

test('speaking and listening override the base motion safely', () => {
  assert.equal(normalizeCharacterState({ motion: 'idle', speaking: true }).motion, 'speaking');
  assert.equal(normalizeCharacterState({ listening: true }).motion, 'listening');
});

test('clamps mouth amplitude to the supported range', () => {
  assert.equal(normalizeCharacterState({ mouthOpen: 4 }).mouthOpen, 1);
  assert.equal(normalizeCharacterState({ mouthOpen: -1 }).mouthOpen, 0);
});

test('notifies subscribers and supports unsubscribe', () => {
  const store = createCharacterStateStore();
  let observed = null;
  const unsubscribe = store.subscribe(state => { observed = state; });
  store.setState({ expression: 'happy' });
  assert.equal(observed.expression, 'happy');
  unsubscribe();
  observed = null;
  store.setState({ expression: 'sad' });
  assert.equal(observed, null);
});
