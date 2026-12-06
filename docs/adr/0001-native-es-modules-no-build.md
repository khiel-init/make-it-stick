# ADR-0001: Native ES modules, no build step

**Status:** Accepted · **Date:** 2026-12-06 · **Deciders:** Khiel

## Context
Lock in was one 437-line `index.html` holding CSS, markup and every feature. Adding goals, insights, backup and an Obsidian bridge to that file would make every change risky. The app must stay offline-capable, free to host (GitHub Pages) and easy to edit without tooling.

## Decision
Split into `css/` and `js/` using native ES modules, loaded with `<script type="module">`. No bundler, no framework. Layers point downward only: `core → domain → services → app → ui`, wired in `js/main.js`. Enforced by `tests/hygiene.test.js`.

## Options considered
| | Native modules (chosen) | Vite + build | Keep single file |
|---|---|---|---|
| Tooling | none | Node, config, CI build | none |
| Testability | domain modules import directly in `node --test` | same | cannot import logic |
| Works from `file://` | **no** (needs http/https) | built output yes | yes |
| Offline/PWA | precache list from a script | plugin | manual list |

## Consequences
- Easier: real module boundaries, unit tests without a DOM, no dependency churn.
- Harder: double-clicking `index.html` no longer works; use `npm run serve` or GitHub Pages.
- Revisit if: the app needs TypeScript, a component framework, or more than roughly 40 modules.

## Action items
- [x] `scripts/precache.mjs` generates the service-worker file list; a test fails if it is stale.
