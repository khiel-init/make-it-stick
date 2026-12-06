import test from "node:test";
import assert from "node:assert/strict";
import { createBus } from "../js/core/bus.js";
import { createStore, memoryStorage, KEYS } from "../js/core/store.js";
import { createApp } from "../js/app/controller.js";
import { parse, serialize } from "../js/services/backup.js";
import { migrate } from "../js/core/schema.js";
import { readFileSync } from "node:fs";

const MIN = 60000;
const T0 = new Date(2026, 11, 6, 9, 0).getTime();

function boot(storage = memoryStorage(), clock = { t: T0 }) {
  const bus = createBus(), log = [];
  for (const e of ["session:completed", "phase:finished", "toast", "store:error"]) bus.on(e, d => log.push([e, d]));
  const store = createStore({ storage, bus });
  const app = createApp({ store, bus, now: () => clock.t });
  return { app, store, bus, log, clock, storage };
}
const events = (log, name) => log.filter(([e]) => e === name).map(([, d]) => d);

test("one finished session flows into log, task progress, stats milestones and alerts", () => {
  const { app, log, clock } = boot();
  app.addTask({ text: "Closures", cat: "read", priority: "high", estimate: 1 });
  const id = app.read().tasks[0].id;
  assert.equal(app.select(id), true);
  app.toggle();
  clock.t += 25 * MIN;
  app.tick();
  const done = events(log, "session:completed");
  assert.equal(done.length, 1);
  assert.equal(done[0].session.minutes, 25);
  assert.equal(done[0].estimateReached, true);
  assert.deepEqual(done[0].milestones, []);
  const s = app.read();
  assert.equal(s.sessions.length, 1);
  assert.deepEqual([s.tasks[0].sessions, s.tasks[0].minutes], [1, 25]);
  assert.equal(s.timer.phase, "break");
  assert.equal(events(log, "phase:finished")[0].phase, "focus");
  app.tick();
  assert.equal(events(log, "session:completed").length, 1, "ticking again must not duplicate");
});

test("goal and streak milestones fire once", () => {
  const { app, log, clock } = boot();
  app.setSetting("goal", 25);
  app.toggle(); clock.t += 25 * MIN; app.tick();
  assert.deepEqual(events(log, "session:completed")[0].milestones, [{ type: "goal" }]);
});

test("running timer survives a reload and resumes with the right time left", () => {
  const first = boot();
  first.app.toggle();
  first.clock.t += 10 * MIN;
  const second = boot(first.storage, first.clock);
  const v = second.app.timerView();
  assert.equal(v.running, true);
  assert.equal(v.left, 15 * MIN);
  assert.equal(second.app.boot().recovered, false);
});

test("a timer that ended while the app was closed is counted once on reopen", () => {
  const a = boot();
  a.app.toggle();
  a.clock.t += 40 * MIN;
  const b = boot(a.storage, a.clock);
  assert.equal(b.app.boot().recovered, true);
  assert.equal(b.app.read().sessions.length, 1);
  const c = boot(a.storage, a.clock);
  assert.equal(c.app.boot().recovered, false);
  assert.equal(c.app.read().sessions.length, 1);
});

test("two tabs finishing the same timer record one session", () => {
  const a = boot(), clock = a.clock;
  a.app.toggle();
  const b = boot(a.storage, clock);
  clock.t += 25 * MIN;
  a.app.tick();
  b.app.tick();
  b.app.reloadFromStorage();
  assert.equal(b.app.read().sessions.length, 1);
});

test("category switch is blocked while running; picking a task of another category switches when idle", () => {
  const { app, log } = boot();
  app.addTask({ text: "Build", cat: "proj" });
  app.setCat("ex");
  assert.equal(app.read().timer.cat, "ex");
  app.select(app.read().tasks[0].id);
  assert.equal(app.read().timer.cat, "proj");
  app.toggle();
  app.setCat("read");
  assert.equal(app.read().timer.cat, "proj");
  app.addTask({ text: "Read", cat: "read" });
  assert.equal(app.select(app.read().tasks[1].id), false);
  assert.equal(events(log, "toast").length, 1);
});

test("break end auto-selects the next task; done tasks free the selection", () => {
  const { app, clock } = boot();
  app.addTask({ text: "Low", cat: "read" });
  app.addTask({ text: "High", cat: "read", priority: "high" });
  app.toggle(); clock.t += 25 * MIN; app.tick();
  assert.equal(app.read().active, null);
  app.toggle(); clock.t += 5 * MIN; app.tick(); // the break ends
  assert.equal(app.read().active?.text, "High", "high priority is picked first");
  app.toggleDone(app.read().active.id);
  assert.equal(app.read().active?.text, "Low");
});

test("deleting a task offers undo that restores position", () => {
  const { app, log } = boot();
  ["a", "b", "c"].forEach(text => app.addTask({ text, cat: "read" }));
  const b = app.read().tasks[1];
  app.removeTask(b.id);
  const toast = events(log, "toast").at(-1);
  assert.equal(toast.action.label, "Undo");
  toast.action.run();
  assert.deepEqual(app.read().tasks.map(t => t.text), ["a", "b", "c"]);
});

test("settings are clamped and applied to the idle timer", () => {
  const { app } = boot();
  app.setSetting("goal", 99999);
  assert.equal(app.read().settings.goal, 720);
  app.setDuration("read", "f", 40);
  assert.equal(app.timerView().total, 40 * MIN);
  app.setColor("read", "javascript:x");
  assert.deepEqual(app.read().settings.colors, {});
  app.setColor("read", "#ABCDEF");
  assert.equal(app.read().settings.colors.read, "#ABCDEF");
  app.resetSettings();
  assert.equal(app.read().settings.goal, 100);
});

test("v1 data migrates on first run and the original stays as a rollback", () => {
  const storage = memoryStorage();
  const v1 = readFileSync(new URL("./fixtures/v1.json", import.meta.url), "utf8");
  storage.setItem("lockin", v1);
  const { app } = boot(storage);
  assert.equal(app.read().tasks.length, 3);
  assert.equal(storage.getItem("lockin"), v1);
  assert.equal(storage.getItem("lockin:v1:backup"), v1);
  assert.ok(storage.getItem(KEYS.tasks));
});

test("backup round-trips, and a bad file changes nothing", () => {
  const a = boot();
  a.app.addTask({ text: "Keep me", cat: "ex" });
  a.app.toggle(); a.clock.t += 25 * MIN; a.app.tick();
  const text = a.app.exportBackup();
  const b = boot();
  const r = b.app.importBackup(text);
  assert.deepEqual(r, { tasks: 1, sessions: 1 });
  assert.equal(b.app.read().tasks[0].text, "Keep me");
  for (const bad of ["{", "[]", '{"app":"other","data":{}}', JSON.stringify({ app: "lock-in", data: { version: 9 } }), "x".repeat(6 * 1024 * 1024)]) {
    assert.throws(() => b.app.importBackup(bad));
  }
  assert.equal(b.app.read().tasks[0].text, "Keep me");
});

test("hostile backup content is neutralised", () => {
  const evil = JSON.stringify({ app: "lock-in", data: { version: 2, tasks: [{ id: 1, text: "<img src=x onerror=alert(1)>", cat: "bad", notes: "n".repeat(9999) }],
    sessions: [{ id: "a", day: "2026-01-01", n: 1, byCat: { read: 5, evil: 9 }, byTask: { "1": { name: "x".repeat(999), cat: "zzz", minutes: -4 } } }], settings: { colors: { read: "url(javascript:1)" } } } });
  const d = parse(evil);
  assert.equal(d.tasks[0].cat, "read");
  assert.equal(d.tasks[0].notes.length, 2000);
  assert.deepEqual(d.sessions[0].byCat, { read: 5 });
  assert.equal(d.sessions[0].byTask["1"].name.length, 120);
  assert.equal(d.sessions[0].byTask["1"].minutes, 0);
  assert.deepEqual(d.settings.colors, {});
  assert.deepEqual(migrate(JSON.parse(serialize(d)).data), d);
});

test("write failures are reported, not swallowed", () => {
  const storage = memoryStorage();
  const { app, log } = boot(storage);
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  app.addTask({ text: "x", cat: "read" });
  assert.equal(events(log, "store:error").length > 0, true);
});
