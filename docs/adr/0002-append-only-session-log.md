# ADR-0002: Append-only session log; stats are derived

**Status:** Accepted · **Date:** 2026-12-06

## Context
v1 stored per-day aggregates (`stats[day][category]`). That made week/month views, streaks, time-of-day and a heatmap impossible, and every new feature had to be wired by hand inside `finish()`.

## Decision
Every finished focus phase appends one record to a session log (`lockin:v2:sessions`) and emits `session:completed` on the bus. Tasks, goals, streaks, alerts and the Obsidian note all subscribe or derive from that. Nothing derived is ever stored. Session ids are deterministic (`s<end timestamp>`), so two tabs finishing the same timer record one session.

## Migration
Each v1 day becomes one `legacy` record that preserves every minute, session count and per-task total (exact times were never stored). The original `lockin` key is left untouched as a rollback and copied to `lockin:v1:backup`. Covered by `tests/schema.test.js`.

## Consequences
- Easier: new statistics are pure functions over the log; no sync bugs.
- Harder: the log grows (about 100 bytes per session; a year of 8 sessions a day is roughly 300 KB).
- Revisit if: the log exceeds a few MB, then move it to IndexedDB.
