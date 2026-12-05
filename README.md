# Lock in

Offline-first focus timer PWA. Vanilla HTML/JS, no build step. Data lives in `localStorage` (settings, tasks, stats) and IndexedDB (custom alarm sounds).

## Run
Serve the folder over https or `localhost` (service worker + install need it), e.g. `python3 -m http.server`, or publish with GitHub Pages.

## How tasks, time and the timer connect
1. Pick a task from the dropdown at the top of the timer card (or press ▶ on a task). The category switches automatically.
2. The timer shows `Working on <task> · Nm so far`, and the tab title shows the task while running.
3. When a focus session finishes, its minutes are added to that task (`task.m`) and to today's per-task log (`stats[day].t`).
4. Task rows show total focused time, and the Today card has a **By task** bar chart.

## Files
| File | Purpose |
|---|---|
| `index.html` | UI, styles and all app logic |
| `sw.js` | Cache-first service worker (bump `V` when shipping changes) |
| `manifest.webmanifest`, `icons/` | Install metadata |

Design decision: [docs/adr-001-task-time-link.md](docs/adr-001-task-time-link.md)
