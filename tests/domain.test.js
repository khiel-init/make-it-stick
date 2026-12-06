import test from "node:test";
import assert from "node:assert/strict";
import * as timer from "../js/domain/timer.js";
import * as taskLib from "../js/domain/tasks.js";
import * as stats from "../js/domain/stats.js";
import { makeSession, appendSession } from "../js/domain/sessions.js";
import { milestones, progress } from "../js/domain/goals.js";
import { normalizeSetting, cleanFolder } from "../js/domain/settings.js";
import { renderBlock, mergeNote, START, END } from "../js/domain/note.js";
import { addDays, weekday, dayKey, clock } from "../js/core/time.js";
import { migrate } from "../js/core/schema.js";

const C = { dur: { read: { f: 25, b: 5 }, ex: { f: 25, b: 5 }, proj: { f: 50, b: 10 }, med: { f: 10, b: 2 } }, lb: 15, lbEvery: 4 };
const MIN = 60000;

test("timer: start, pause, resume keep exact remaining time", () => {
  let s = timer.initial("read", C);
  assert.equal(timer.remaining(s, 0), 25 * MIN);
  s = timer.start(s, C, 1000);
  assert.equal(timer.remaining(s, 1000 + 5 * MIN), 20 * MIN);
  s = timer.pause(s, 1000 + 5 * MIN);
  assert.equal(s.left, 20 * MIN);
  s = timer.start(s, C, 99999);
  assert.equal(s.end, 99999 + 20 * MIN);
  assert.equal(s.startedAt, 1000, "resume must not move the session start");
});

test("timer: finishing focus yields a deterministic session and a break; long break every N", () => {
  let s = timer.start(timer.initial("proj", C), C, 0);
  assert.equal(timer.due(s, 50 * MIN - 1), false);
  assert.equal(timer.due(s, 50 * MIN), true);
  const r = timer.complete(s, C);
  assert.deepEqual(r.session, { id: `s${50 * MIN}`, start: 0, end: 50 * MIN, cat: "proj", minutes: 50 });
  assert.equal(r.state.phase, "break");
  assert.equal(timer.total(r.state, C), 10 * MIN);
  const long = { ...r.state, cycle: 4 };
  assert.equal(timer.total(long, C), 15 * MIN);
  assert.equal(timer.label(long, C), "Long break");
  const back = timer.complete(r.state, C);
  assert.equal(back.session, null);
  assert.equal(back.state.phase, "focus");
});

test("timer: skip, reset, category change and restore", () => {
  let s = timer.start(timer.initial("read", C), C, 0);
  s = timer.skip(s, C);
  assert.deepEqual([s.phase, s.running, s.left], ["break", false, 5 * MIN]);
  assert.equal(timer.setCat("med", C).left, 10 * MIN);
  const running = timer.start(timer.initial("ex", C), C, 5000);
  assert.deepEqual(timer.restore(JSON.parse(JSON.stringify(running)), C, "read"), running);
  assert.equal(timer.restore({ cat: "nope" }, C, "proj").cat, "proj");
  assert.equal(timer.restore(null, C, "ex").left, 25 * MIN);
  assert.equal(timer.restore({ ...running, end: "x" }, C, "ex").running, false);
});

test("sessions: appending the same id twice is ignored (two tabs finishing one timer)", () => {
  const s = makeSession({ id: "s1", day: "2026-12-01", start: 1, end: 2, cat: "read", minutes: 25, taskId: 7, taskName: "A" });
  const a = appendSession([], s), b = appendSession(a.list, s);
  assert.deepEqual([a.added, b.added, b.list.length], [true, false, 1]);
});

test("tasks: add, update, done, remove + undo, progress", () => {
  let t = taskLib.addTask([], { text: "  Learn closures ", cat: "read", priority: "high", estimate: 2 }, 1);
  t = taskLib.addTask(t, { text: "Build app", cat: "proj" }, 2);
  assert.equal(taskLib.addTask(t, { text: "   " }, 3).length, 2);
  assert.deepEqual(t.map(x => x.priority), ["high", "low"]);
  t = taskLib.updateTask(t, 2, { text: "", due: "2026-12-06", priority: "bogus" });
  assert.equal(t[1].text, "Build app");
  assert.equal(t[1].due, "2026-12-06");
  assert.equal(t[1].priority, "low");
  const p1 = taskLib.addProgress(t, 1, 25), p2 = taskLib.addProgress(p1.tasks, 1, 25);
  assert.equal(taskLib.estimateReached(p1.task), false);
  assert.equal(taskLib.estimateReached(p2.task), true);
  assert.equal(taskLib.estimateReached(taskLib.toggleDone(p2.tasks, 1)[0]), false);
  const r = taskLib.removeTask(t, 1);
  assert.equal(r.tasks.length, 1);
  assert.deepEqual(taskLib.restoreTask(r.tasks, r.removed, r.index).map(x => x.id), [1, 2]);
});

test("tasks: Today = high or due; backlog; done; next; reorder", () => {
  let t = [];
  [["a", "low", null], ["b", "high", null], ["c", "low", "2026-12-06"], ["d", "low", "2026-12-20"]].forEach(([text, priority, due], i) => { t = taskLib.addTask(t, { text, cat: "read", priority, due }, i + 1); });
  t = taskLib.toggleDone(t, 4);
  const s = taskLib.sections(t, "2026-12-06");
  assert.deepEqual(s.today.map(x => x.text), ["b", "c"]);
  assert.deepEqual(s.backlog.map(x => x.text), ["a"]);
  assert.deepEqual(s.done.map(x => x.text), ["d"]);
  assert.equal(taskLib.nextOpen(t, "2026-12-06").text, "b");
  assert.equal(taskLib.sections(t, "2026-12-06", "proj").today.length, 0);
  const moved = taskLib.moveTask(t, 1, 1, [1, 2]);
  assert.deepEqual(moved.map(x => x.id), [2, 1, 3, 4]);
  assert.deepEqual(moved.map(x => x.order), [0, 1, 2, 3]);
  assert.equal(taskLib.moveTask(t, 1, -1, [1, 2]), t);
});

const sess = (day, cat, minutes, id) => makeSession({ id, day, start: 1, end: 2, cat, minutes });

test("stats: day totals, ranges, legacy records count too", () => {
  const legacy = migrate({ stats: { "2026-12-01": { n: 2, read: 50 } } }).sessions;
  const days = stats.byDay([...legacy, sess("2026-12-01", "ex", 25, "a"), sess("2026-12-02", "read", 25, "b")]);
  assert.deepEqual([days.get("2026-12-01").minutes, days.get("2026-12-01").n], [75, 3]);
  const sum = stats.summary(days, "2026-12-01", "2026-12-02");
  assert.deepEqual([sum.minutes, sum.n, sum.activeDays, sum.byCat.read], [100, 4, 2, 75]);
  assert.deepEqual(stats.lastDays(days, "2026-12-02", 3).map(d => d.minutes), [0, 75, 25]);
});

test("stats: streaks survive month and DST boundaries; today empty does not break it", () => {
  const mk = list => stats.byDay(list.map((d, i) => sess(d, "read", 25, `x${i}`)));
  const days = mk(["2026-03-07", "2026-03-08", "2026-03-09", "2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"]);
  assert.deepEqual(stats.streaks(days, "2026-11-04"), { current: 4, best: 4 });
  assert.equal(stats.streaks(days, "2026-11-05").current, 4, "today not done yet keeps the streak alive");
  assert.equal(stats.streaks(days, "2026-11-06").current, 0, "a missed full day breaks it");
  assert.equal(stats.streaks(new Map(), "2026-11-06").best, 0);
  assert.equal(addDays("2026-03-07", 2), "2026-03-09");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("stats: heatmap is 12 weeks, Monday-first, no future cells", () => {
  const days = stats.byDay([sess("2026-12-03", "read", 100, "a"), sess("2026-12-04", "read", 25, "b")]);
  const h = stats.heatmap(days, "2026-12-06", 12);
  assert.equal(h.length, 84);
  assert.equal(weekday("2026-12-06"), 6);
  assert.equal(h[83].day, "2026-12-06");
  assert.equal(h.find(c => c?.day === "2026-12-03").level, 4);
  assert.equal(h.find(c => c?.day === "2026-12-04").level, 1);
  const mid = stats.heatmap(days, "2026-12-02", 2);
  assert.equal(mid.filter(c => c === null).length, 4, "Thu..Sun of the current week are in the future");
});

test("stats: top tasks and best day", () => {
  const a = makeSession({ id: "1", day: "2026-12-01", start: 1, end: 2, cat: "read", minutes: 25, taskId: 5, taskName: "Closures" });
  const b = makeSession({ id: "2", day: "2026-12-02", start: 1, end: 2, cat: "read", minutes: 50, taskId: 5, taskName: "Closures" });
  const c = makeSession({ id: "3", day: "2026-12-02", start: 1, end: 2, cat: "ex", minutes: 25, taskId: 6, taskName: "Arrays" });
  assert.deepEqual(stats.topTasks([a, b, c], "2026-12-01", "2026-12-02").map(t => [t.name, t.minutes]), [["Closures", 75], ["Arrays", 25]]);
  assert.equal(stats.topTasks([a, b, c], "2026-12-02", "2026-12-02", 1).length, 1);
  assert.equal(stats.bestDay(stats.byDay([a, b, c])).day, "2026-12-02");
});

test("goals: progress and milestones", () => {
  assert.deepEqual(progress(150, 100), { pct: 100, reached: true, remaining: 0 });
  assert.equal(progress(40, 100).pct, 40);
  assert.deepEqual(milestones({ beforeMinutes: 75, afterMinutes: 100, goal: 100, streakBefore: 3, streakAfter: 4 }), [{ type: "goal" }, { type: "streak", days: 4 }]);
  assert.deepEqual(milestones({ beforeMinutes: 25, afterMinutes: 50, goal: 100, streakBefore: 0, streakAfter: 1 }), []);
});

test("settings: clamps numbers and sanitizes the vault folder", () => {
  assert.equal(normalizeSetting("goal", 5), 10);
  assert.equal(normalizeSetting("goal", "abc"), 10);
  assert.equal(normalizeSetting("scale", 1.12), 1.12);
  assert.equal(normalizeSetting("sound", true), true);
  assert.equal(cleanFolder("../../Windows"), "Windows");
  assert.equal(cleanFolder("04-Daily/a:b/Notes"), "04-Daily/Notes");
  assert.equal(cleanFolder("  "), "04-Daily");
  assert.equal(cleanFolder("a/b/c/d/e"), "a/b/c");
});

test("time helpers", () => {
  assert.equal(dayKey(new Date(2026, 0, 5, 23, 59)), "2026-01-05");
  assert.equal(clock(61000), "01:01");
  assert.equal(clock(-5), "00:00");
});

const noteInput = () => ({
  day: "2026-12-06", goal: 100,
  tasks: [{ id: 5, done: true }],
  sessions: [makeSession({ id: "1", day: "2026-12-06", start: new Date(2026, 11, 6, 9, 10).getTime(), end: new Date(2026, 11, 6, 9, 35).getTime(), cat: "read", minutes: 25, taskId: 5, taskName: "Closures <!-- x -->" })],
});

test("note: block content, marker injection is neutralised", () => {
  const b = renderBlock(noteInput());
  assert.ok(b.startsWith(START) && b.endsWith(END));
  assert.match(b, /Focus: 25 min across 1 session \(goal 100 min, 25%\)/);
  assert.match(b, /- \[x\] Closures x \(25m\)/);
  assert.match(b, /09:10-09:35 · Coding reading · Closures x/);
  assert.equal((b.match(/lockin:start/g) || []).length, 1);
  assert.equal(renderBlock({ ...noteInput(), day: "2026-01-01" }), "");
});

test("note: merge is idempotent and never touches text outside the block", () => {
  const block = renderBlock(noteInput());
  const mine = "# My day\n\nSome thoughts.\n";
  const once = mergeNote(mine, block, "2026-12-06");
  assert.ok(once.startsWith(mine.trimEnd()));
  assert.equal(mergeNote(once, block, "2026-12-06"), once);
  const edited = once + "\nAfter text I wrote later.\n";
  const updated = mergeNote(edited, block.replace("25 min", "50 min"), "2026-12-06");
  assert.ok(updated.includes("50 min") && !updated.includes("Focus: 25 min"));
  assert.ok(updated.endsWith("After text I wrote later.\n"));
  assert.ok(updated.startsWith("# My day"));
  assert.equal(mergeNote("", block, "2026-12-06").startsWith("# 2026-12-06\n\n"), true);
  assert.equal(mergeNote("keep", "", "2026-12-06"), "keep");
});

test("note: a stray start marker without an end never deletes the user's text", () => {
  const block = renderBlock(noteInput());
  const broken = `intro\n${START}\nuser wrote this and lost the end marker\n`;
  const once = mergeNote(broken, block, "2026-12-06");
  assert.ok(once.includes("user wrote this and lost the end marker"));
  const twice = mergeNote(once, block, "2026-12-06");
  assert.ok(twice.includes("user wrote this and lost the end marker"));
});
