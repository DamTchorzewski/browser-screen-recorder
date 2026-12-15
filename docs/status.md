# Status

What works, what waits, what is missing, per milestone of [plan.md](plan.md). As of 2026-12-15.

| Milestone | Branch                    | State       | Notes                                                                                    |
| --------- | ------------------------- | ----------- | ---------------------------------------------------------------------------------------- |
| M0        | `chore/bootstrap`         | merged      | tooling, CI, community files, docs, design tokens, app shell                             |
| M1        | `feat/recorder`           | merged      | screen, camera, mic → OPFS chunks; projects; raw playback                                |
| M2        | `feat/compositor`         | merged      | WebGL2 compositor, inspector; 60 fps on a mid laptop unproven                            |
| M3        | `feat/export`             | merged      | MP4 (H.264/AV1 + AAC), WebM (VP9 + Opus), GIF; progress, cancel                          |
| Design    | `feat/design-system`      | merged      | Studio Ember tokens, Geist, three-column studio, timeline look                           |
| M4        | `feat/timeline-editor`    | merged      | split, trim, cut, speed, eased zooms aimed on the stage, undo                            |
| M5        | `feat/auto-zoom`          | merged      | cursor tracker, clicks, Auto-zoom, smooth cursor, click rings; standard arrow only       |
| M6        | `feat/smart-blur-presets` | in review   | tracked blur and pixelate regions, Hide text (flag), presets gallery, JSON import/export |
| M7        | `chore/launch`            | not started |                                                                                          |

## Waiting for the owner

- GitHub settings from [repository.md](repository.md).
- Firebase project and the DNS record for `framecraft.damreboot.pl`.
