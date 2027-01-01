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
