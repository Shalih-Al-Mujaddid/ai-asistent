# Rey Desktop — 2D Live2D Foundation

Status: **design/specification only**. This document does not claim that a Live2D model, renderer, or second window has been implemented.

## Target

Windows 10 desktop companion with two presentation surfaces:
1. Main application window for settings, conversation history, permissions, and diagnostics.
2. Small transparent, always-on-top floating character window that can be moved freely.

Both surfaces must use the same character asset and animation state. The floating companion must not be a second independently animated character.

Character appearance is locked to the user's reference: long black hair with blue-red accents, white outfit, dark trousers, and sandals. Do not redesign the costume or replace it with a futuristic outfit.

## Existing repository baseline

The current application is Electron + Three.js + `@pixiv/three-vrm`, with a VRM asset in `assets/`. The Groq provider work is on `feat/groq-free-ai-provider`; this branch starts from that work. The current renderer is therefore **3D VRM**, not Live2D. This branch is a deliberate transition track; preserve the VRM branch as a rollback/reference until the 2D renderer is verified.

## Chosen 2D runtime

Use the official **Live2D Cubism SDK for Web** inside Electron's Chromium renderer. It uses WebGL and is listed by Live2D as supported on Windows browsers. Keep Electron's main process responsible for window lifecycle, placement, permissions, and narrowly-scoped OS actions. Keep model rendering and animation in the renderer.

Official references:
- Cubism SDK overview: https://www.live2d.com/en/sdk/about/
- Cubism SDK for Web: https://www.live2d.com/en/sdk/download/web/
- Platform support: https://docs.live2d.com/en/cubism-sdk-manual/platform/

Do not vendor or commit Cubism Core/runtime files until the SDK license terms and redistribution requirements have been reviewed for the intended distribution.

## Required source art before rigging

No layered PSD or Live2D model source is currently present in the inspected repository. The existing `.vrm` is not a substitute for separated 2D artwork. Rigging cannot be completed reliably from a flattened screenshot.

Prepare one layered PSD at the original character proportions, transparent background, with clean overlaps and no baked-in shadows across moving parts. Minimum layer groups:

- Head/base face, ears, neck
- Eye whites, irises, pupils, highlights, upper lids, lower lids (left/right separately)
- Eyebrows (left/right), mouth base and mouth shape set
- Hair back, side locks, bangs/fringe, loose strands (separated where they must sway)
- Torso and white clothing, collar, sleeves (left/right)
- Upper/lower arms and hands (left/right)
- Dark trousers, upper/lower legs (left/right)
- Sandals/feet (left/right)
- Distinct blue and red hair accents on separate layers

All layers must preserve the exact reference design. Hidden overlap areas should be painted behind joints so bending does not reveal empty gaps. Avoid merging left/right limbs or eye parts.

## Initial rig parameter contract

| Parameter family | Intended control |
|---|---|
| Face X/Y/Z | Head turn and tilt |
| Body X/Z | Torso sway |
| Eye L/R Open | Independent blinking and squint |
| Eye Ball X/Y | Gaze tracking |
| Brow L/R Y/Angle | Emotion |
| Mouth Open/Form | Speech lip-sync |
| Breath | Idle breathing |
| Hair physics | Back hair, bangs, side locks, accents |
| Arm/leg pose | Gesture and walk/step motion |

Motion/expression groups: `Idle`, `Listening`, `Thinking`, `Speaking`, `Happy`, `Sad`, `Surprised`, `Angry`, `Wave`, and `Step`. These are target names, not evidence that motions already exist.

## Desktop window architecture

- Main process owns two BrowserWindows: a normal app window and a transparent companion window.
- Both windows load the same renderer bundle and the same model manifest.
- The companion is frameless, transparent, always-on-top, and draggable; it must not steal focus during ordinary movement.
- Use a single state owner in the main process (or a small local state service) for selected model, expression, motion, visibility, and position.
- Do not create a second microphone listener when both windows are open. Audio capture belongs to one owner only.
- Provide a tray/keyboard recovery route so the floating window can be recovered if moved off-screen. This is a recovery affordance, not a permanent on-screen control bar.

## AI, voice, and laptop permissions

- Keep the selected AI provider behind the existing `ai-client.js` interface; do not couple Live2D animation to Groq-specific response formats.
- Feed recognized user speech to the same conversation path as typed text.
- Drive mouth opening from TTS/audio amplitude and expressions from structured emotion metadata, with neutral fallbacks.
- Microphone capture must be explicit and visible in app settings/status; first-run OS permission prompts cannot be bypassed. A continuous-listening mode needs a clear user opt-in and a reliable mute/stop route.
- Desktop actions must go through a narrow allowlisted command layer. Ask for confirmation before destructive, financial, account, file deletion, or security-sensitive actions. Never expose arbitrary shell execution to model output.

## Implementation gates

1. **Asset gate:** receive the user's original image/reference and a layered PSD (or explicitly approve a separate illustration/layering workflow). Inspect the layers before rigging.
2. **Model gate:** create and test a minimal Cubism model with blink, mouth, head movement, and hair physics.
3. **Renderer gate:** add a Live2D renderer behind a feature flag while retaining the VRM fallback.
4. **Window gate:** add the floating companion window and shared state; test dragging, multi-monitor placement, DPI scaling, and recovery on Windows 10.
5. **Voice gate:** connect listening, interruption, TTS, lip-sync, and expressions; test echo rejection and microphone permission failure.
6. **Safety gate:** verify command allowlists, confirmations, and audit logs before enabling laptop control.

## Immediate blocker / next input

The repository currently contains only a VRM model asset for the character; no layered 2D source art or Live2D `.moc3` model is present. The next concrete input needed for the asset gate is the original character reference image at the highest available resolution and, if available, its layered PSD. Do not generate substitute clothing or alter the design while waiting.
