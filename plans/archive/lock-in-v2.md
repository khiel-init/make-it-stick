# Lock In v2 — Complete Architecture & Feature Wiring Plan

Repo: https://github.com/khiel-init/make-it-stick.git
Status: **COMPLETE. Phases 0–7 built; see the execution record at the end.**

---

## 1. Thesis (one sentence)

Lock In is an offline-first focus app where **every finished session flows automatically into your tasks, stats, goals, streaks, and notes** — one event, everything stays in sync.

**Audience:** one person (you), phone + laptop, studying coding, installed as a PWA, no accounts.
**Pitch level:** simple on the surface (start a session in ≤ 2 taps), deep underneath.

---

## 2. What I audited (current state)

Files: `index.html` (437 lines, ~39 KB, CSS + HTML + JS in one file), `sw.js`, `manifest.webmanifest`, 4 icons.

### Keep (already good)
- Offline PWA with a service worker; manifest + maskable icon.
- Timer is timestamp-based (`T.end = Date.now() + left`), so it survives tab throttling.
- Custom end-of-session sounds in IndexedDB; wake lock; focus mode; vibration/notifications.
- Accessibility basics: 44px targets, `aria-live`, `prefers-reduced-motion`, focus rings.
- Theming through CSS variables; safe-area insets; mobile bottom nav + desktop two-column.

### Problems found (each one traced to code)
| # | Finding | Evidence | Consequence |
|---|---|---|---|
| 1 | Everything lives in one file | timer, tasks, stats, audio, settings, install, SW registration all in `index.html` | Violates "one responsibility per file"; every change risks everything |
| 2 | **A running timer is lost on reload/close** | `T` is never part of the saved state `S`; `save()` only writes `S` | You lose a 50-min project session if the tab dies |
| 3 | No session log, only per-day totals | `S.stats[day][cat]` and `d.t[taskId]` are aggregates | Week/month views, streaks, time-of-day, heatmap are impossible without a schema change |
| 4 | Stats show today only | `renderStats()` reads `S.stats[day()]` only | No sense of consistency over time |
| 5 | Tasks are minimal | only `text, cat, done, p, m` | No priority, due date, estimate, notes, edit, reorder; delete has no undo |
| 6 | Data can vanish silently | `store.set` swallows errors (`catch(e){}`); no schema version; no export/import; sounds in IndexedDB are not exportable | Quota/private-mode failure = silent data loss; no way to move devices |
| 7 | Features are wired by hand inside `finish()` | `finish()` directly updates stats, task, chime, notify | Adding goals/streaks/Obsidian means editing `finish()` each time |
| 8 | Dead leftover | `lockin-theme` is read once as a default, never written | Confusing; remove in migration |
| 9 | Service worker precache is a hard-coded list | `FILES=[...]`, cache name `lockin-v3` | Splitting files without updating this breaks offline |
| 10 | No tests, no README, no CSP | git history shows README deleted | Nothing protects behavior during a refactor |

---

## 3. Information architecture

| View | One job | Sections | Next step (CTA) |
|---|---|---|---|
| **Focus** | Start the right session in ≤ 2 taps | task picker, category, dial, controls, daily-goal ring | **Start focus** |
| **Tasks** | Decide what to work on next | quick add, Today (High / Low), Backlog, Done | **▶ Work on this** |
| **Insights** | Show whether you're consistent | today / week / month, streak, heatmap, category split, per-task time | **Set a daily goal** |
| **Settings** | Tune the app | Appearance, Timer, Goals, Alerts, Integrations (Obsidian), Data (backup), App | **Back up my data** |

- Mobile bottom nav: **Focus · Tasks · Insights · Settings**. Desktop: two columns (Focus left, Tasks/Insights right) as today.
- Vocabulary used everywhere (UI, code, docs): **session, task, goal, streak, vault**.
- Command palette (`/` or `Ctrl+K`) reaches every view and action → no orphan features.

---

## 4. Target architecture

Vanilla **ES modules, no build step**, GitHub-Pages friendly. Dependencies point **down only**; `domain/` has no DOM; `ui/` never touches storage.

```
make-it-stick/
├─ index.html                 shell only: markup + <script type="module" src="js/main.js">
├─ css/                       tokens.css · base.css · layout.css · components.css
├─ js/
│  ├─ main.js                 boot: build modules, subscribe handlers, first render
│  ├─ core/
│  │  ├─ bus.js               tiny pub/sub (the event spine)
│  │  ├─ store.js             versioned state, per-key persistence, migrations, error surfacing
│  │  ├─ schema.js            v1→v2 migration + validation (also used by import)
│  │  └─ time.js              day keys, week ranges, formatting (pure)
│  ├─ domain/                 PURE logic, unit-tested
│  │  ├─ timer.js             state machine: idle/focus/break, persisted, timestamp-based
│  │  ├─ tasks.js             CRUD, priority, due, estimate, reorder, progress
│  │  ├─ sessions.js          append-only session log (source of truth)
│  │  ├─ stats.js             derived: day/week/month, streaks, heatmap (never stored)
│  │  ├─ goals.js             daily goal + streak rules
│  │  └─ settings.js          defaults + validation
│  ├─ services/               browser APIs behind small interfaces
│  │  ├─ audio.js  notify.js  wakelock.js  install.js
│  │  ├─ backup.js            export/import JSON (validated, size-capped)
│  │  ├─ obsidian.js          vault bridge (File System Access API + .md download fallback)
│  │  └─ tabsync.js           `storage` event → keep two open tabs consistent
│  └─ ui/                     views + components, render-only
│     ├─ focus-view.js  tasks-view.js  insights-view.js  settings-view.js
│     └─ palette.js  toast.js  icons.js  dialog.js
├─ sw.js                      versioned precache generated from one manifest list + update toast
├─ tests/                     node --test: timer, tasks, stats, schema/migration, backup
├─ docs/adr/                  0001 modules-no-build · 0002 session-log · 0003 obsidian-bridge
└─ plans/                     pending/ · archive/
```

### The event spine (this is what "connect everything" means)

```
timer finishes ──► bus.emit('session:completed', { id, start, end, cat, minutes, taskId })
   ├─ sessions.append()          append-only log = source of truth
   ├─ tasks.addProgress()        minutes + session count; suggests "done" when estimate is hit
   ├─ stats (derived)            recomputed on demand — nothing to keep in sync
   ├─ goals.check()              daily goal reached? streak extended? → toast
   ├─ audio / notify / haptics   same alerts as today
   └─ obsidian.queueDailyNote()  appends "## Lock In" block to 04-Daily/YYYY-MM-DD.md
```

Adding a feature later = one new subscriber. `finish()` is never edited again.

### Data model v2
- Keys: `lockin:v2:settings`, `:tasks`, `:sessions`, `:timer` (running timer persisted so reload resumes it), plus the existing IndexedDB `lockin-sounds`.
- **Migration v1 → v2** (no history lost): `S.tasks` → tasks (add `priority:"low"`, `order`); `S.stats[day]` → "legacy" session records `{day, cat, minutes, n, legacy:true}` (exact times can't be reconstructed, totals are preserved); `S.set` → settings; `lockin-theme` dropped. The v1 blob is kept under `lockin:v1:backup` until you confirm v2 is fine.
- `store.js` surfaces write failures (toast + "export now" prompt) instead of swallowing them.

---

## 5. Phases (vertical slices, risk-first)

Sizes: XS/S/M. Every phase ends **shippable and green**; the app never sits half-broken between phases.

### Phase 0 — Safety net (S)
Verified when: migration and current behavior are pinned by tests before anything moves.
- **0.1 v1 fixture + data-shape tests (S)** — DONE. Timer/stats *behavior* tests can't import from the monolith, so they move to Phase 1–2 when that logic is extracted. Original acceptance: a v1 localStorage fixture exists; tests pin today's rules. Verify: `node --test tests/`. Files: `tests/fixtures/v1.json`, `tests/*.test.js`. Blocked by: none.
- **0.2 `schema.js` migration v1→v2 (S)** — DONE (7/7 tests pass).  Acceptance: fixture migrates with totals preserved; idempotent; invalid input rejected. Verify: `node --test tests/schema.test.js`. Blocked by: 0.1.

### Phase 1 — Split without changing behavior (M)
Verified when: the app looks and behaves identically, offline still works.
- **1.1 Extract CSS + JS into modules (M)** — Acceptance: `index.html` is a shell; same UI; no global leaks. Verify: parity checklist (§7) + `node --check` on every module. Blocked by: 0.2.
- **1.2 `sw.js` v4 with new precache list + update toast (S)** — Acceptance: offline cold start works; new version shows "Update ready". Verify: DevTools → Offline reload (you, on device). Blocked by: 1.1.

### Phase 2 — Event spine + resumable timer (M)  ← highest risk, done early
Verified when: close the tab mid-session, reopen, timer continues with correct time left.
- **2.1 `bus.js`, `store.js`, `sessions.js`, `timer.js` state machine (M)** — Acceptance: `finish()` only emits `session:completed`; handlers do the rest; timer state persisted. Verify: `node --test tests/timer.test.js`. Blocked by: 1.1.
- **2.2 Multi-tab safety via `tabsync.js` (S)** — Acceptance: two tabs can't run two timers; edits in one tab appear in the other. Verify: unit test of the conflict rule + manual two-tab check. Blocked by: 2.1.

### Phase 3 — Tasks v2 (M)
Verified when: you can plan a day and the timer picks the next task for you.
- **3.1 Priority (High/Low), due date, estimate, notes, edit, drag/keyboard reorder, undo delete (M)** — Acceptance: all fields persist and migrate; "Today" list = High first; delete shows Undo for 6 s. Verify: `node --test tests/tasks.test.js`. Blocked by: 2.1.
- **3.2 Task ↔ timer wiring (S)** — Acceptance: after a break, the next open task is auto-selected (toggle in Settings); estimate progress shows `2/4 🍅`; hitting the estimate offers "Mark done". Verify: unit tests on `tasks.addProgress`. Blocked by: 3.1.

### Phase 4 — Insights, goals, streaks (M)
Verified when: week/month numbers equal the sum of the session log.
- **4.1 `stats.js` derived views (S)** — Acceptance: day/week/month totals, current + best streak, 12-week heatmap, category split, top tasks; timezone/day-boundary safe. Verify: `node --test tests/stats.test.js` (includes DST + midnight cases). Blocked by: 2.1.
- **4.2 Insights view + daily goal ring + streak toast (M)** — Acceptance: goal (minutes, default 100) editable; ring on Focus view; streak toast on first session of the day that extends it. Verify: stats tests + manual. Blocked by: 4.1.

### Phase 5 — Data safety + Obsidian bridge (M)
Verified when: you can wipe the browser, restore from a file, and see today's sessions inside your vault.
- **5.1 Backup / restore (S)** — Acceptance: export JSON (settings, tasks, sessions; sounds optional); import validates via `schema.js`, caps size (e.g., 5 MB), escapes all text on render; "Restore" never partially applies. Verify: `node --test tests/backup.test.js` (malformed + oversized + script-in-task-name cases). Blocked by: 0.2.
- **5.2 Obsidian bridge (M)** — Acceptance: (a) Desktop Chromium: pick the vault folder once (handle stored in IndexedDB), daily note `04-Daily/YYYY-MM-DD.md` gets/updates a `## Lock In` block (sessions, minutes by category, tasks worked); (b) everywhere else: "Download today's note (.md)". Never overwrites content outside its own marked block. Verify: unit test on the markdown block renderer/merger (idempotent re-run); manual picker test on desktop. Blocked by: 4.1, 5.1.

### Phase 6 — Visual redesign + command palette (M)
Verified when: all views pass a contrast + keyboard-only walkthrough.
- **6.1 Design tokens + redesigned components (M)** — Acceptance: tokens in `tokens.css` only; both themes; reduced-motion respected; category colors keep meaning. Verify: contrast check script on token pairs (WCAG AA) + visual review by you. Blocked by: 1.1 (can run parallel to 3–5).
- **6.2 Command palette + shortcuts (S)** — Acceptance: `Ctrl/Cmd+K` or `/` opens; every view/action reachable; shortcuts listed in Settings. Verify: manual keyboard-only pass. Blocked by: 3.1, 4.2, 5.1.

### Phase 7 — Hardening and docs (S)
- **7.1 CSP meta, self-host fonts for offline/privacy, a11y pass, Lighthouse PWA/Perf/A11y ≥ 95 (S)** — Verify: Lighthouse on the deployed Pages URL (you) + `grep` for inline handlers. Blocked by: 6.1.
- **7.2 README + ADRs 0001–0003 + archive this plan with an execution record (XS)** — Blocked by: all.

---

## 6. Decision log (recommendation first — "yes" accepts it)

| ID | Decision | Recommended | Why | Status |
|---|---|---|---|---|
| D1 | Code structure | Native ES modules, no build step | Keeps zero-tooling, offline, GitHub Pages; real module boundaries and testability | **decided ✅** |
| D2 | Obsidian | Folder-picker write (desktop Chromium) + `.md` download fallback | Real "connected" feel where supported, still works on phone | **decided ✅** |
| D3 | Visual direction | Near-black + violet accent, keep the 4 category colors | Minimalist, calm, keeps category meaning | **decided ✅** |
| D4 | Source of truth | Append-only session log; stats derived, never stored | Can't drift out of sync | assumed |
| D5 | Storage | localStorage (split keys) + IndexedDB (sounds); no backend | Zero cost, private, offline | assumed |
| D6 | Task priority | Two levels: High / Low (+ due date, estimate) | Fast to use; matches the existing task flow | assumed |
| D7 | Tests | `node --test` on pure domain modules, no framework | No dependencies | assumed |

### Assumptions I'm making — correct me now or I proceed
1. **No accounts, no cloud sync, no backend.** Data stays on-device; cross-device = backup file.
2. UI language stays **English**.
3. Same four categories and default durations (25/5, 25/5, 50/10, 10/2; long break 15 every 4).
4. Default daily goal **100 focus minutes** (editable).
5. Deployment stays **GitHub Pages** (https), so ES modules and the service worker work.
6. Success criteria: no data loss on upgrade (migration test passes), resume within 1 s after reload, Lighthouse ≥ 95 on PWA/Accessibility, all domain modules covered by tests.
7. **I can run unit tests, syntax checks and static checks here, but I cannot open a real browser/phone.** Visual, install, notification, and picker checks are on your device — I'll give a short checklist per phase.

### Board lens (compact review of this plan)
- **CEO:** the differentiator is the session-event spine + Obsidian bridge, not more settings.
- **CFO:** cost stays $0 (static hosting, no backend); biggest cost is time → slice by phase, each shippable.
- **COO:** phases are independent after Phase 2; Phase 6 can run in parallel.
- **CLO:** nothing leaves the device; imported files are treated as untrusted; sounds you upload stay local.
- **CISO:** import/restore is the real attack surface → schema validation + size cap + always-escape; CSP; no third-party scripts (fonts self-hosted).

---

## 7. Parity checklist (Phase 1 gate, on your device)
Start/pause/resume/reset/skip · category lock while running · task picker · add/done/delete task · today stats · settings persist after reload · custom sound plays · focus mode + `f`/Esc · install prompt · offline reload.

## 8. Always / Never
- **Always:** one responsibility per file; derived stats; migration tested before use; every phase shippable.
- **Never (out of scope):** accounts/cloud sync, a framework rewrite (React/Vue), native wrappers, AI features, social/leaderboards, third-party analytics.

## 9. Not yet specified
- Phase 5.2: exact Obsidian note template (heading names / whether to link `[[tasks]]`) — decided at pickup against your vault conventions.
- Phase 6.1: final typography choice (fonts must be self-hosted) — researched at pickup.

## 10. Progress
| Phase | Status |
|---|---|
| 0 Safety net | done: `core/schema.js` + migration tests |
| 1 Split | done: `css/` + `js/` modules, `index.html` is a shell, `sw.js` v4 with update toast |
| 2 Event spine + resumable timer | done: `bus`, `store`, `app/controller`, session log, persisted timer, tab sync |
| 3 Tasks v2 | done: priority, due, estimate, notes, edit, move up/down, undo delete, auto-next |
| 4 Insights + goals | done: week/month, streaks, heatmap, goal ring, milestone toasts |
| 5 Backup + Obsidian | done: validated backup/restore, vault bridge with `.md` fallback |
| 6 Visual + palette | done: near-black + violet tokens, command palette, shortcuts |
| 7 Hardening + docs | done in code: CSP, self-hosted fonts, tests, README, ADRs. Device checks below are yours |

## 11. Execution record (what changed vs this plan)
- Added an `app/` layer (`controller.js`) between `domain/` and `ui/` to own the timer and emit events.
- Reordering uses Move up / Move down in the edit dialog instead of drag, so it works by keyboard and touch.
- Service worker is cache-first with no background refresh; a version change (hash of all files) is the only update path, which avoids mixing old and new modules.
- Added a Vault folder setting (default `04-Daily`) and a jsdom UI smoke test beyond the plan.
- Custom sounds are not included in the JSON backup (stay in IndexedDB).
- Phase 0.1 behaviour tests moved to the extracted modules (done in Phase 1–2).

### Verified here
`npm test`: 51 tests (migration, timer, tasks, stats incl. DST and month edges, note merge safety, backup hostile input, event spine, two-tab dedupe, reload resume, UI journey in jsdom, WCAG AA contrast in both themes, CSP/layering checks, precache freshness). CSS parses cleanly; no duplicate ids.

### NOT verified (needs a real browser or phone)
Visual layout and polish, install prompt, notifications, wake lock, sound playback, the vault folder picker, offline reload, the update toast, and Lighthouse scores (target >= 95 PWA/Accessibility). Checklist: the parity checklist in section 7, plus: reload mid-session resumes; Settings → Obsidian → connect → finish a session → note updated; Export then Erase then Restore; second tab stays in sync.
