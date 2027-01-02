'use strict';

// Transport adapter for synchronizing independent character renderers.
// Electron objects are injected by the main process; this module is testable in Node.
const CHANNEL = 'zen:character-state';

function createCharacterBroadcaster(store, getWindows) {
  if (!store || typeof store.getState !== 'function' || typeof store.subscribe !== 'function') {
    throw new TypeError('A character state store is required');
  }
  if (typeof getWindows !== 'function') throw new TypeError('getWindows must be a function');

  const publish = state => {
    for (const window of getWindows()) {
      if (!window || window.isDestroyed?.()) continue;
      const contents = window.webContents;
      if (!contents || contents.isDestroyed?.()) continue;
      contents.send(CHANNEL, state);
    }
  };

  const unsubscribe = store.subscribe(publish);
  return Object.freeze({
    channel: CHANNEL,
    sync(window) {
      if (!window || window.isDestroyed?.()) return false;
      const contents = window.webContents;
      if (!contents || contents.isDestroyed?.()) return false;
      contents.send(CHANNEL, store.getState());
      return true;
    },
    dispose: unsubscribe
  });
}

module.exports = { CHANNEL, createCharacterBroadcaster };
