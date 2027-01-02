# Character state contract

This is the first isolated code foundation for the planned dual-window character. It does not load a model or create Electron windows.

## Module

- `src/character/character-state.js` normalizes motion, expression, speech/listening flags, and mouth amplitude.
- Unknown motion/expression values fall back to safe defaults. No renderer-provided string is treated as code or a file path.
- The store is renderer-independent so the Electron main process can later relay validated snapshots over a narrow IPC channel.
- `test/character-state.test.js` contains Node tests for validation, clamping, notifications, and unsubscribe behavior.

## Planned use

The main process will own one authoritative state store. Main and companion BrowserWindows will each render their own Live2D instance and receive state snapshots via a dedicated IPC channel. Do not share a WebGL model instance between windows.

## Not implemented yet

- No second BrowserWindow or IPC wiring has been added.
- No Cubism SDK/Core or model assets have been added.
- No artwork has been altered.
- No AI/audio service is connected to this contract yet.

## Verification

The tests are committed but have not been executed in this environment. Run `npm test` on the Windows development machine after pulling this branch.

## Renderer broadcaster (implemented)

`src/character/character-broadcaster.js` is an Electron-independent transport adapter.
The main process can inject a window provider and use it to broadcast the normalized
state to each renderer on the `zen:character-state` channel. A newly created window
can call `sync(window)` to receive the current snapshot immediately. Destroyed
windows and webContents are skipped. Call `dispose()` when the bridge is no longer
needed.

The adapter does not create BrowserWindows, register IPC handlers, expose IPC to
renderer code, or load Live2D. Those remain integration tasks for the Electron main
process and preload layer. The companion renderer must receive state through a
narrow preload API rather than direct access to ipcRenderer.

A focused Node test file is at `test/character-broadcaster.test.js`. It covers
broadcast to two renderers, initial synchronization, and destroyed-window handling.
The tests have been added but have not yet been executed in this environment.
