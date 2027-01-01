'use strict';

// Shared, renderer-independent character state contract.
// This module intentionally contains no Electron, Live2D, or user artwork dependency.

const MOTIONS = new Set([
  'idle', 'blink', 'listening', 'thinking', 'speaking',
  'step-left', 'step-right'
]);
const EXPRESSIONS = new Set([
  'neutral', 'happy', 'sad', 'surprised', 'confused', 'relaxed'
]);

function normalizeCharacterState(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('Character state must be an object');
  }

  const motion = MOTIONS.has(input.motion) ? input.motion : 'idle';
  const expression = EXPRESSIONS.has(input.expression) ? input.expression : 'neutral';
  const speaking = input.speaking === true;
  const listening = input.listening === true;

  return Object.freeze({
    motion: speaking ? 'speaking' : listening ? 'listening' : motion,
    expression,
    speaking,
    listening,
    mouthOpen: Number.isFinite(input.mouthOpen)
      ? Math.max(0, Math.min(1, input.mouthOpen))
      : 0,
    updatedAt: Number.isFinite(input.updatedAt) ? input.updatedAt : Date.now()
  });
}

function createCharacterStateStore(initialState) {
  let state = normalizeCharacterState(initialState);
  const listeners = new Set();

  return Object.freeze({
    getState: () => state,
    setState: patch => {
      state = normalizeCharacterState({ ...state, ...patch });
      for (const listener of listeners) listener(state);
      return state;
    },
    subscribe: listener => {
      if (typeof listener !== 'function') throw new TypeError('Listener must be a function');
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  });
}

module.exports = { normalizeCharacterState, createCharacterStateStore };
