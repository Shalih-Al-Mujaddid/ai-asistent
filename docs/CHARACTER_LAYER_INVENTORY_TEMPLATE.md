# ZEN character source and layer review sheet

Status: blank working template. This is not an assertion that source artwork or layers exist.

## Source asset record

- Original file name:
- File format: PNG / JPG / PSD / CLIP / other
- Pixel dimensions:
- Color profile:
- Transparent background: yes / no
- Source location:
- Date received:
- Original preserved unchanged: yes / no

## Visual identity lock

Before cutting or repainting, compare against the user's original reference:

- [ ] Long black hair
- [ ] Blue hair accents in the same locations and colors as reference
- [ ] Red hair accents in the same locations and colors as reference
- [ ] White outfit, same design and details
- [ ] Dark trousers
- [ ] Sandals
- [ ] Original face, proportions, palette, silhouette and accessories preserved
- [ ] No invented futuristic costume or unrelated accessories

## Layer inventory

Record the exact layer names from the working PSD/CLIP file. Mark N/A when a part is not visible in the source; do not invent it.

| Group | Required separations where visible | Present | Needs reconstruction | Review |
|---|---|---:|---:|---:|
| Head | face, ears, neck, shadows | [ ] | [ ] | [ ] |
| Eyes | whites, iris, pupil, highlights, upper/lower lids | [ ] | [ ] | [ ] |
| Brows | left/right brow | [ ] | [ ] | [ ] |
| Mouth | closed/open/smile shapes | [ ] | [ ] | [ ] |
| Hair rear | rear hair mass and long locks | [ ] | [ ] | [ ] |
| Hair front | bangs and side locks | [ ] | [ ] | [ ] |
| Hair accents | blue and red strands, separated by actual visible shape | [ ] | [ ] | [ ] |
| Torso | skin, white outfit front/back and details | [ ] | [ ] | [ ] |
| Arms | upper/lower arms, hands | [ ] | [ ] | [ ] |
| Legs | dark trousers, separated at intended joints | [ ] | [ ] | [ ] |
| Feet | left/right feet and sandals/straps | [ ] | [ ] | [ ] |

## Deformation and overlap review

- [ ] Hidden pixels painted behind head/neck joins
- [ ] Hair overlap behind face reconstructed
- [ ] Shoulder and sleeve overlap reconstructed
- [ ] Elbow and wrist overlap reconstructed
- [ ] Waist, hip and trouser overlap reconstructed
- [ ] Knee and ankle overlap reconstructed
- [ ] Sandal straps remain visually continuous during foot movement
- [ ] No transparent gaps at expected maximum deformation
- [ ] No visible edge halos or background remnants

## Cubism rig review

Only fill this section after the layered artwork exists and opens correctly in Cubism Editor.

- [ ] Head angle X/Y/Z
- [ ] Body angle X/Y/Z
- [ ] Eye open and eye ball X/Y
- [ ] Brows
- [ ] Mouth open/form
- [ ] Hair physics
- [ ] Breath
- [ ] Supported arm/hand poses
- [ ] Expression set
- [ ] Idle/blink/listening/thinking/speaking motions
- [ ] Gentle step/position transition tested without limb tearing

## Export and integration review

- [ ] Exported model3.json
- [ ] Exported moc3
- [ ] Textures present
- [ ] Physics/settings present where used
- [ ] Motions and expressions present
- [ ] Model opens in Cubism Viewer
- [ ] Standalone Electron test renderer loads model
- [ ] Main and companion windows load independent model instances
- [ ] Character state is synchronized over narrow IPC messages
- [ ] Existing VRM renderer and user data remain untouched until acceptance tests pass

## Sign-off

- Source artwork visually checked against the user's reference:
- Layer reconstruction approved:
- Cubism model checked:
- Electron test checked:
- Outstanding defects:
- Reviewer/date:
