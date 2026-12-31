# ZEN Desktop AI — Live2D Asset Pipeline

Status: planning artifact only. No Live2D model, PSD, rig, or renderer has been created by this document.

## Product constraints

- Target: Windows 10 desktop app, Electron.
- Character: preserve the user's supplied anime reference: long black hair with blue/red accents, white outfit, dark trousers, sandals.
- Do not redesign the character, recolor the outfit, or substitute a futuristic costume.
- The same Live2D model must be usable in the main application window and a separate transparent, always-on-top desktop companion window.
- Preserve existing user data and the current desktop app while the 2D renderer is developed behind a feature boundary.

## Current repository facts (checked 2026-12-26)

- `package.json` identifies an Electron 33.2.1 app with Node >=20.
- Runtime dependencies include Three.js 0.170.0 and `@pixiv/three-vrm` 3.3.0.
- `index.html` and `renderer.js` currently load a Three.js/VRM renderer.
- No `docs/REY_2D_LIVE2D_FOUNDATION.md` file was present on the default branch at inspection.
- No PSD, Cubism project, or exported Live2D model was verified in the repository.
- Therefore the 2D character and Live2D rig are NOT implemented yet.


## SDK selection check (2026-12-26)

- Live2D's official download page lists **Cubism 5 SDK for Web R6**, update history dated **2026-12-24**.
- Use the official stable Web SDK package as the implementation target, not the expired Cubism 5.4 alpha announcement.
- Download requires reviewing and accepting Live2D's current Proprietary Software and Open Software license agreements. Confirm the applicable individual/enterprise terms before redistributing an app or model.
- The SDK package includes Cubism Core; do not fetch an unofficial Core binary or commit it to this repository without checking the license terms.
- Official references: https://www.live2d.com/en/sdk/download/web/ and https://docs.live2d.com/en/cubism-sdk-manual/top/.

## Stage 0 — source artwork and layer preparation

Required source: the highest-resolution original character image supplied by the user. It must be available in the current project workspace before cutting layers. Do not redraw missing body parts by guessing.

Create a layered working file (PSD or compatible layered format) with at least these groups:

1. Head: face base, ears, neck, face shadow.
2. Eyes: left/right whites, irises, pupils, highlights, upper/lower lids, brows.
3. Mouth: closed, open, smile/frown shapes (separate layers suitable for mouth forms).
4. Hair: back hair, side locks, front bangs, separate blue/red accent strands, top/crown, loose strands.
5. Body: torso/skin, white outfit front/back, collar, sleeves, garment details.
6. Arms: upper/lower arms and hands separated at joints.
7. Legs: dark trousers with upper/lower sections and feet.
8. Sandals: left/right footwear and visible straps.
9. Optional accessories only if they exist in the supplied reference.

Layer requirements:
- Keep the reference proportions, colors, clothing, and silhouette.
- Separate parts that need independent deformation.
- Paint hidden overlap regions behind joints (neck under head, hair behind face, shoulders under sleeves, elbows, hips, knees, ankles).
- Keep clean transparent edges; no background baked into character layers.
- Name layers consistently in English or Indonesian; do not flatten the final rig source.
- Keep an untouched copy of the original reference.

## Stage 1 — Cubism rig

Use Live2D Cubism Editor to create the model from the prepared layered source. Suggested parameter families:
- Head: ParamAngleX/Y/Z.
- Body: ParamBodyAngleX/Y/Z.
- Eyes: ParamEyeLOpen, ParamEyeROpen, ParamEyeBallX/Y.
- Brows: left/right brow form and angle.
- Mouth: ParamMouthOpenY and ParamMouthForm.
- Hair: physics-driven sway parameters for back/front locks and accent strands.
- Arms/hands: pose parameters only where the artwork supports clean joint separation.
- Breath: ParamBreath.

Create motions/expressions: idle, blink, listening, thinking, speaking, happy, sad, surprised, confused, and a gentle movement/step transition. Avoid implying full-body walking until the source art has sufficient separated limbs and a tested motion.

Export the Cubism model package with its model3 JSON, moc3, physics, motions, expressions, textures, and required runtime Core. Do not commit proprietary SDK/Core binaries unless their license permits redistribution.

## Stage 2 — Electron integration architecture

Keep the existing VRM renderer intact while the Live2D renderer is developed separately.

Proposed structure:
- `src/character/CharacterController.js`: state-to-expression/motion mapping.
- `src/character/live2d/Live2DRenderer.js`: Cubism Web renderer adapter.
- `src/character/live2d/model/`: user-provided exported model files (ignored by Git until licensing and size are checked).
- `src/windows/main-window.js`: main app window lifecycle.
- `src/windows/companion-window.js`: transparent, frameless, always-on-top companion window.
- A narrow IPC API exposes character state and approved desktop actions; renderer must not receive unrestricted Node access.

Both windows load the same model asset and share a single character-state contract. Window position and visibility are persisted separately from conversation memory. Free movement is constrained to the visible desktop work area and supports drag repositioning plus optional bounded autonomous wandering.

## Stage 3 — AI and voice state contract

AI responses should produce structured state hints, not arbitrary executable code:
- listening -> listening motion
- model is preparing response -> thinking motion
- audio playback -> speaking motion + mouth amplitude
- interruption -> stop current audio and return to listening
- emotion -> allowlisted expression name

Use the existing AI provider adapter where possible; do not couple the Live2D renderer to Groq/OpenAI APIs. Audio capture, speech recognition, TTS, and barge-in are separate services. Microphone activation must respect Windows permission and a visible, understandable privacy indicator; do not attempt to bypass OS permission prompts.

## Stage 4 — safe desktop control

Expose an allowlisted capability registry. Read-only actions can run directly; consequential actions (file deletion, sending messages, installing software, changing system settings) require explicit confirmation. Log actions without storing secrets. Never execute model-generated shell text directly.

## Acceptance gates

1. Source artwork and layered file visually match the user's reference.
2. Cubism model opens in the Editor with no missing textures or broken joints.
3. Model renders in a standalone Electron test view before replacing any existing renderer.
4. Idle, blink, mouth, listening, thinking, and expression controls are verified.
5. Main and companion windows can render the same model independently.
6. Dragging and bounded movement do not move the character off-screen.
7. Existing user data, VRM assets, AI settings, and app startup remain untouched until a tested migration is approved.

## Immediate next action

Obtain the original character image in the current project workspace, then prepare the layer inventory against the actual pixels. PSD/CLIP with existing separated layers is preferred. If only a flattened image exists, layer separation and reconstruction must be reviewed before rigging; do not claim the artwork is rig-ready.


## Re-audit — 2026-12-27

This audit was performed against the current branch files and the available conversation/Library image search.

### Verified repository state

- `package.json` still declares Electron 33.2.1, Node >=20, Three.js 0.170.0, and `@pixiv/three-vrm` 3.3.0.
- `index.html` still contains the existing control bar and text input.
- `renderer.js` still imports Three.js/VRM and initializes the existing VRM renderer. No Live2D SDK/runtime import or model loader was found in the inspected renderer.
- This branch contains this planning document, but the inspected paths do not establish that any Live2D implementation exists.
- The Library image search returned unrelated artwork (katana/suit portraits, silver-haired portraits, and unrelated graphics). None can be safely treated as the requested character reference. No source artwork was modified or repurposed.

### Architecture clarification

The main window and desktop companion should load the same exported Live2D model package independently in their own renderer contexts. They should synchronize through a narrow IPC state channel (motion/expression/audio state), not attempt to share one WebGL model instance across separate Electron windows. This avoids coupling renderer lifecycles and lets either window recover independently.

### Current blocker

No verified source image matching the specified black long hair with blue/red accents, white outfit, dark trousers, and sandals was found in the available files. No PSD/CLIP layer source or Cubism project/model was found in the inspected repository paths. Rigging cannot responsibly start until the actual source image is available.

### Next executable step

Place the original character image (preferably the layered PSD/CLIP source) in the project workspace. Then prepare and review the layer map against that exact artwork before editing or rigging. Keep the existing VRM renderer and user data untouched until the Live2D test view passes its acceptance gates.


## Re-audit — 2026-12-29

Checked the current branch against GitHub again.

### Current branch relationship

- `feat/zen-live2d-asset-pipeline` exists.
- It is 4 commits ahead of `main` and 0 commits behind at the time of this check.
- The branch adds only the two planning documents in this feature area: this pipeline document and `docs/CHARACTER_LAYER_INVENTORY_TEMPLATE.md`.
- No Live2D source/runtime implementation has been committed by this branch.

### Current application files inspected

- `package.json`: Electron 33.2.1, Three.js 0.170.0, and `@pixiv/three-vrm` 3.3.0 remain the installed application stack. No Live2D dependency is declared.
- `main.js`: creates one transparent, frameless, always-on-top BrowserWindow and exposes a broad existing IPC API. There is no second companion BrowserWindow yet.
- `index.html`: still contains the legacy status bar, text input, and microphone/file/hide/close controls.
- `renderer.js`: still imports Three.js and VRM, loads `.vrm` files, and has no Cubism model loader or Live2D state controller. Its current microphone path still uses the `oi/uy` wake-word gate and a five-minute activation window; do not describe it as continuous natural conversation or as already migrated to Live2D.

### Asset search result

The current Library image search did not find a source image matching the requested character. The returned unrelated images must not be reused. No matching PSD/CLIP source, Cubism project, `.moc3`, or exported Live2D model was verified in the inspected repository paths.

### Public SDK version check

- Live2D's official Web SDK download page lists **Cubism 5 SDK for Web R6**, with update history dated **2026-12-24**.
- Live2D's official Editor download page lists **Cubism Editor 5.3.05**, dated **2026-11-17**, as its stable release.
- The 5.4 alpha announcement is not a stable production target.
- Official references: https://www.live2d.com/en/sdk/download/web/ and https://www.live2d.com/en/cubism/download/editor/.

### Next implementation gate

Do not add a guessed model or replace the current VRM renderer. First obtain the exact source artwork in the workspace. Then create and review a layered PSD/CLIP working copy, preserve the untouched original, and export a minimal Cubism test model. Only after that should a separate Live2D test renderer and companion-window prototype be implemented behind a feature boundary.


## Repository re-audit (2026-12-30)

This section records a fresh read of the branch files. It does not claim that Live2D implementation has started.

### Verified files

- `package.json`: Electron 33.2.1, Node >=20, Three.js 0.170.0, and `@pixiv/three-vrm` 3.3.0 are declared. No Cubism SDK or Live2D runtime dependency is declared.
- `main.js`: currently creates one full-work-area transparent BrowserWindow. It has a tray menu and global shortcut for showing/hiding the existing window. There is no second companion BrowserWindow yet.
- `index.html`: loads the existing Three.js import map and a single `renderer.js` canvas. No Live2D canvas/runtime is present.
- Existing source therefore remains a single-window VRM implementation. This branch must not be described as having a 2D renderer or a floating second window.

### Architecture decision before coding

Implement the companion window as a second BrowserWindow only after the model asset exists and a minimal Cubism renderer can load it in isolation.

Suggested lifecycle:
1. Keep the current main window and VRM path unchanged.
2. Add a dedicated companion-window factory in the main process, with a separate preload and a minimal allowlisted IPC surface.
3. Load the same exported model directory in both windows, each with its own renderer/model instance.
4. Send only typed character-state events (motion, expression, mouth amplitude, visibility) over IPC. Do not send arbitrary script or shell commands.
5. Keep companion window bounds inside the active display work area; handle display changes and DPI scaling.
6. Add drag movement first. Add bounded autonomous wandering only after drag, click-through behavior, and multi-monitor bounds have been tested.
7. Keep a tray-based recovery/show path even if the visible control panel is removed.

### Voice and privacy finding

The existing `renderer.js` is still a chunk-based microphone/VAD and transcription flow with a wake phrase and a time-limited active session. It is not equivalent to continuous low-latency full-duplex streaming voice. Any later always-on mode must have an explicit privacy state and must not bypass Windows microphone permission.

### Current SDK fact check

Live2D's official Web SDK download page and manual now list Cubism 5 SDK for Web R6 with an update date of 2026-12-24. The official SDK uses WebGL; its Core and SDK distribution are governed by Live2D license agreements. Re-check license terms before bundling or distributing runtime binaries.

Official sources:
- https://www.live2d.com/en/sdk/download/web/
- https://docs.live2d.com/en/cubism-sdk-manual/top/
- https://docs.live2d.com/en/cubism-sdk-manual/platform/

### Next implementation gate

Do not install or vendor Cubism runtime files yet. First obtain the actual source artwork (preferably layered PSD/CLIP, or the original high-resolution image). Then record exact dimensions, inspect layer separations, and approve a reconstructed layered source before rigging. If the source is a flattened image, label any manual reconstruction clearly and preserve the untouched original.


## Repository audit — 2026-12-31

This section records a fresh read of the branch files on 2026-12-31.

### Verified implementation facts

- `package.json` still declares Electron 33.2.1, Three.js 0.170.0, and `@pixiv/three-vrm` 3.3.0. It has syntax-check and Node test scripts, but no Live2D dependency.
- `index.html` still contains a Three.js import map, a VRM canvas, a text input, and microphone/file/hide/close controls. It is not yet a Live2D UI.
- `renderer.js` still imports Three.js and the VRM loader, loads `.vrm` files, and drives VRM humanoid/expression animation. Its speech capture still uses a wake-word/session activation path in the currently inspected branch.
- `main.js` currently creates one transparent always-on-top BrowserWindow (`win`) and its IPC API closes over that single window. There is no second companion BrowserWindow or independent window lifecycle module in the inspected file.
- The repository contains planning documents and a blank layer inventory template, not a verified user source image, layered PSD/CLIP, Cubism project, or exported `.moc3` model.
- No code change or automated test was performed during this audit.

### Architecture decision clarified

Do not try to turn the current full-screen transparent VRM window into both UI surfaces. Introduce a separate companion window only after a model asset can be loaded in a minimal standalone renderer. Keep the main application window and companion window as separate BrowserWindow instances, each with its own WebGL context and Live2D model instance.

Use a narrow IPC contract, for example:

- Main process owns both window instances and their lifecycle.
- A validated `character-state` message carries only allowlisted state values: `idle`, `listening`, `thinking`, `speaking`, and allowlisted expressions.
- Position updates are numeric, clamped to the current display work area, and never accept arbitrary shell commands.
- The renderer receives no direct Node access. Keep `contextIsolation` enabled and `nodeIntegration` disabled; expose only explicit preload methods.
- Do not add microphone auto-start, file access, or desktop-control permissions as a side effect of the Live2D renderer migration.

### Current public SDK check — 2026-12-31

Live2D's official download page still lists **Cubism 5 SDK for Web R6**, with update history dated **2026-12-24**. The SDK is intended for rendering Cubism Editor exports; it does not create the artwork or rig. Review the current proprietary/open software agreements and release-license conditions before distributing binaries or an app.

Official references:
- https://www.live2d.com/en/sdk/download/web/
- https://docs.live2d.com/en/cubism-sdk-manual/cubism-sdk-for-web/
- https://docs.live2d.com/en/cubism-sdk-manual/platform/

### Next implementation gate

The next code task should be a reversible, isolated Live2D renderer spike, but it is blocked on a valid exported Cubism model package. Until a source image or model package is available, the next safe engineering work is limited to a mock renderer using placeholder geometry clearly labelled as a test fixture—not a substitute character—and a narrow window/IPC prototype. Do not claim a Live2D character or rig exists.
