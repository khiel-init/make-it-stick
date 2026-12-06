import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { migrate, SCHEMA_VERSION } from "../js/core/schema.js";

const v1 = () => JSON.parse(readFileSync(new URL("./fixtures/v1.json", import.meta.url)));
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

test("v1 tasks survive with their progress and get v2 defaults", () => {
  const d = migrate(v1());
  assert.equal(d.version, SCHEMA_VERSION);
  assert.deepEqual(d.tasks.map(t => t.text), ["Finish JS closures chapter", "Solve 5 array problems", "Build Lock in v2"]);
  assert.equal(d.tasks[0].sessions, 3);
  assert.equal(d.tasks[0].minutes, 75);
  assert.equal(d.tasks[1].done, true);
  assert.equal(d.tasks[2].minutes, 0);
  assert.ok(d.tasks.every(t => t.priority === "low" && t.due === null && t.estimate === 0));
});

test("no focus minute or session is lost", () => {
  const raw = v1(), d = migrate(raw);
  const oldMinutes = Object.values(raw.stats).reduce((a, s) => a + (s.read || 0) + (s.ex || 0) + (s.proj || 0) + (s.med || 0), 0);
  const oldSessions = Object.values(raw.stats).reduce((a, s) => a + s.n, 0);
  assert.equal(d.sessions.reduce((a, s) => a + sum(s.byCat), 0), oldMinutes);
  assert.equal(d.sessions.reduce((a, s) => a + s.n, 0), oldSessions);
  assert.equal(d.sessions[0].byTask["1733000000001"].minutes, 50);
  assert.ok(d.sessions.every(s => s.legacy === true));
});

test("settings, durations and selection carry over", () => {
  const d = migrate(v1());
  assert.equal(d.settings.theme, "dark");
  assert.equal(d.settings.scale, 1.12);
  assert.deepEqual(d.durations.read, { f: 30, b: 5 });
  assert.deepEqual(d.durations.med, { f: 10, b: 2 });
  assert.equal(d.ui.cat, "proj");
  assert.equal(d.ui.activeTaskId, 1733000000001);
  assert.equal(d.settings.snd.focus, "ding.mp3");
});

test("migration is idempotent", () => {
  const once = migrate(v1());
  assert.deepEqual(migrate(once), once);
});

test("empty or partial v1 data still migrates", () => {
  const d = migrate({});
  assert.deepEqual([d.tasks, d.sessions], [[], []]);
  assert.equal(d.durations.proj.f, 50);
  assert.equal(d.ui.activeTaskId, null);
});

test("untrusted input is cleaned or rejected", () => {
  for (const bad of [null, undefined, [], "x", 42]) assert.throws(() => migrate(bad), TypeError);
  assert.throws(() => migrate({ version: 99 }), /Unsupported data version/);
  const d = migrate({
    tasks: [{ id: 1, text: "x".repeat(500), cat: "hack", p: -5, m: "NaN" }, { id: 1, text: "dup id" }, { text: "   " }],
    stats: { "not-a-day": { n: 9 }, "2026-01-01": { n: 1, read: -10, evil: 5 } },
    set: { colors: { read: "javascript:alert(1)", ex: "#6cb6ff" }, nested: { a: 1 } },
  });
  assert.equal(d.tasks.length, 2);
  assert.equal(d.tasks[0].text.length, 120);
  assert.equal(d.tasks[0].cat, "read");
  assert.equal(d.tasks[0].sessions, 0);
  assert.equal(new Set(d.tasks.map(t => t.id)).size, 2);
  assert.deepEqual(d.sessions.map(s => s.day), ["2026-01-01"]);
  assert.deepEqual(d.sessions[0].byCat, {});
  assert.deepEqual(d.settings.colors, { ex: "#6cb6ff" });
  assert.equal("nested" in d.settings, false);
});

test("the v1 fixture's hostile color is dropped", () => {
  const d = migrate(v1());
  assert.deepEqual(d.settings.colors, { read: "#ffb454" });
});
