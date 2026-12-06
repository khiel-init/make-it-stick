# Lock in

An offline-first focus app for coding study: Pomodoro-style timer, prioritised tasks, streaks and insights, and an optional Obsidian daily-note bridge. No accounts, no backend; your data stays in your browser.

## Run it
ES modules need http(s), so double-clicking `index.html` will not work.

```bash
npm run serve        # or: python3 -m http.server
```
Deploy by publishing the repository root with GitHub Pages. Nothing needs to be built.

## What it does
- **Focus:** timer that survives reloads (timestamp-based, persisted), four categories, long breaks, auto-start option, wake lock, focus mode, custom sounds.
- **Tasks:** High/Low priority, due date, estimate, notes, edit, reorder, undo delete. *Today* shows high-priority and due tasks first; the next task is picked for you after a break.
- **Insights:** daily goal ring, streaks, 7/30-day charts, 12-week heatmap, category split, top tasks.
- **Data safety:** versioned storage, automatic v1 migration, JSON backup/restore, save errors are shown instead of swallowed.
- **Obsidian:** after each session a marked "Lock In" block is written into your daily note (desktop Chrome/Edge), or download it as `.md`.
- **PWA:** installable, works offline, updates only when you tap **Reload** so a running session is never interrupted.
- **Keyboard:** `Space` start/pause, `Ctrl/Cmd+K` or `/` command palette, `F` focus mode, `N` new task.

## How it is built
```
core/      bus, versioned store, schema + migration, time, IndexedDB helper
domain/    pure logic with no DOM: timer, tasks, sessions, stats, goals, settings, note
app/       controller: owns the timer, applies actions, emits events on the bus
services/  browser APIs: audio, notifications, wake lock, install, backup, Obsidian, tab sync
ui/        render-only views: focus, tasks, insights, settings, palette, toast, dialogs
```
One event drives everything: a finished session emits `session:completed`, and the log, task progress, goals, streaks, alerts and Obsidian note all follow from it. Decisions are recorded in `docs/adr/`.

## Develop
```bash
npm install          # only for the jsdom smoke test
npm test             # logic, migration, backup, UI smoke test, contrast, CSP/layering checks
npm run precache     # run after adding or changing ANY app file (rewrites the list in sw.js)
```
`tests/sw.test.js` fails if the precache list is out of date.

## Upgrading from the single-file version
Your tasks, settings and stats are migrated automatically on first load. The original data stays under the old `lockin` key (and a copy under `lockin:v1:backup`). The old service worker keeps serving the old version until every open Lock in tab or app window is closed, so close them once after deploying.

## Known limits
- Custom sounds live in this browser's IndexedDB and are not part of the backup file.
- Writing into an Obsidian folder needs desktop Chromium; other browsers use the `.md` download.
- Browsers drop folder permission after a restart: tap **Sync now** in Settings once.
- Cross-device sync is out of scope: move data with backup/restore.
