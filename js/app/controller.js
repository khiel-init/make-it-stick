// Composition of the domain: owns the timer, applies every user action, and announces what happened
// on the bus. UI and services only listen to events; finish() is never edited to add a feature.
import * as timer from "../domain/timer.js";
import * as taskLib from "../domain/tasks.js";
import * as stats from "../domain/stats.js";
import { appendSession, makeSession } from "../domain/sessions.js";
import { milestones } from "../domain/goals.js";
import { withDefaults, normalizeSetting } from "../domain/settings.js";
import { dayKey } from "../core/time.js";
import { CATS } from "../core/cats.js";
import { migrate } from "../core/schema.js";
import * as backup from "../services/backup.js";

const HEX = /^#[0-9a-f]{6}$/i;

export function createApp({ store, bus, now = Date.now }) {
  const S = () => store.state;
  const settings = () => withDefaults(S().settings);
  const cfg = () => { const s = settings(); return { dur: S().durations, lb: s.lb, lbEvery: s.lbEvery }; };
  const today = () => dayKey(new Date(now()));
  const activeTask = () => S().tasks.find(t => t.id === S().ui.activeTaskId && !t.done) ?? null;
  const toast = (message, extra = {}) => bus.emit("toast", { message, ...extra });

  let T = timer.restore(store.loadTimer(), cfg(), S().ui.cat);
  if (T.cat !== S().ui.cat) store.set({ ui: { ...S().ui, cat: T.cat } });

  const saveTimer = () => { store.saveTimer(T); bus.emit("state:changed", { slices: ["timer"] }); };

  function milestonesFor(prev, next, day) {
    const before = stats.byDay(prev), after = stats.byDay(next);
    return milestones({
      beforeMinutes: before.get(day)?.minutes ?? 0, afterMinutes: after.get(day)?.minutes ?? 0, goal: settings().goal,
      streakBefore: stats.streaks(before, day).current, streakAfter: stats.streaks(after, day).current,
    });
  }

  function select(id) {
    const task = id == null ? null : S().tasks.find(t => t.id === id && !t.done);
    if (id != null && !task) return false;
    if (T.running && task && task.cat !== T.cat) { toast("Pause first to switch category."); return false; }
    if (task && task.cat !== T.cat) {
      T = timer.setCat(task.cat, cfg());
      store.set({ ui: { cat: task.cat, activeTaskId: task.id } });
    } else store.set({ ui: { ...S().ui, activeTaskId: task?.id ?? null } });
    saveTimer();
    return true;
  }
  function pickNext() { const next = taskLib.nextOpen(S().tasks, today()); if (next) select(next.id); }

  /** One place where a phase ends. Emits session:completed (only if the session is new) then phase:finished. */
  function finish() {
    const ended = T.phase, c = cfg();
    const { state, session } = timer.complete(T, c);
    let payload = null;
    if (session) {
      const task = activeTask();
      const made = makeSession({ ...session, day: dayKey(new Date(session.end)), taskId: task?.id ?? null, taskName: task?.text ?? "" });
      const { list, added } = appendSession(S().sessions, made);
      if (added) {
        const progressed = task ? taskLib.addProgress(S().tasks, task.id, session.minutes) : { tasks: S().tasks, task: null };
        const ms = milestonesFor(S().sessions, list, made.day);
        store.set({ sessions: list, tasks: progressed.tasks });
        payload = { session: made, task: progressed.task, estimateReached: taskLib.estimateReached(progressed.task), milestones: ms };
      }
    }
    T = state;
    if (settings().auto) T = timer.start(T, c, now());
    if (ended === "break" && settings().autoNext && !activeTask()) pickNext();
    saveTimer();
    if (payload) bus.emit("session:completed", payload);
    bus.emit("phase:finished", { phase: ended, cat: state.cat, running: T.running });
  }

  const setTasks = tasks => store.set({ tasks });

  const api = {
    read() {
      const c = cfg();
      return { settings: settings(), durations: S().durations, tasks: S().tasks, sessions: S().sessions, ui: S().ui, timer: T, cfg: c, today: today(), active: activeTask() };
    },
    timerView() { const c = cfg(); return { ...T, left: timer.remaining(T, now()), total: timer.total(T, c), label: timer.label(T, c), fresh: timer.isFresh(T, c), active: activeTask() }; },
    /** Call once at startup. A timer that ran out while the app was closed is finished now. */
    boot() { if (timer.due(T, now())) { finish(); return { recovered: true }; } return { recovered: false }; },
    tick() { if (timer.due(T, now())) finish(); },

    toggle() { T = T.running ? timer.pause(T, now()) : timer.start(T, cfg(), now()); saveTimer(); },
    skip() { T = timer.skip(T, cfg()); saveTimer(); },
    reset() { T = timer.reset(T, cfg()); saveTimer(); },
    setCat(cat) {
      if (T.running || !CATS.includes(cat)) return;
      const active = activeTask();
      T = timer.setCat(cat, cfg());
      store.set({ ui: { cat, activeTaskId: active && active.cat === cat ? active.id : null } });
      saveTimer();
    },
    select, workOn: select,

    addTask(fields) { setTasks(taskLib.addTask(S().tasks, fields, taskLib.newId(now()))); },
    updateTask(id, patch) {
      const old = S().tasks.find(t => t.id === id);
      setTasks(taskLib.updateTask(S().tasks, id, patch));
      if (old && patch.cat && patch.cat !== old.cat && S().ui.activeTaskId === id) store.set({ ui: { ...S().ui, activeTaskId: null } });
    },
    toggleDone(id) {
      setTasks(taskLib.toggleDone(S().tasks, id));
      if (S().ui.activeTaskId === id && S().tasks.find(t => t.id === id)?.done) {
        store.set({ ui: { ...S().ui, activeTaskId: null } });
        if (settings().autoNext && !T.running) pickNext();
        saveTimer();
      }
    },
    removeTask(id) {
      const { tasks, removed, index } = taskLib.removeTask(S().tasks, id);
      if (!removed) return;
      setTasks(tasks);
      if (S().ui.activeTaskId === id) store.set({ ui: { ...S().ui, activeTaskId: null } });
      toast("Task deleted", { action: { label: "Undo", run: () => api.restoreTask(removed, index) } });
    },
    restoreTask(task, index) { setTasks(taskLib.restoreTask(S().tasks, task, index)); },
    moveTask(id, dir, visibleIds) { setTasks(taskLib.moveTask(S().tasks, id, dir, visibleIds)); },
    clearDone() { setTasks(S().tasks.filter(t => !t.done)); },

    setSetting(key, value) {
      store.set({ settings: { ...S().settings, [key]: normalizeSetting(key, value) } });
      T = timer.refresh(T, cfg());
      saveTimer();
    },
    setDuration(cat, which, value) {
      const [lo, hi] = which === "f" ? [1, 180] : [1, 60];
      const v = Math.min(hi, Math.max(lo, Math.round(+value) || lo));
      store.set({ durations: { ...S().durations, [cat]: { ...S().durations[cat], [which]: v } } });
      T = timer.refresh(T, cfg());
      saveTimer();
    },
    setColor(cat, hex) {
      const colors = { ...S().settings.colors };
      if (hex && HEX.test(hex)) colors[cat] = hex; else delete colors[cat];
      store.set({ settings: { ...S().settings, colors } });
    },
    setSoundName(slot, name) {
      const snd = { ...S().settings.snd };
      if (name) snd[slot] = String(name).slice(0, 80); else delete snd[slot];
      store.set({ settings: { ...S().settings, snd } });
    },
    resetSettings() { store.set({ settings: {}, durations: migrate({}).durations }); T = timer.refresh(T, cfg()); saveTimer(); },
    wipe() { store.replaceAll(migrate({})); store.clearTimer(); T = timer.initial(S().ui.cat, cfg()); saveTimer(); },

    exportBackup() { return backup.serialize(S(), new Date(now())); },
    /** Parses first, applies only if fully valid. Returns counts for the confirmation message. */
    importBackup(text) {
      const data = backup.parse(text);
      store.replaceAll(data);
      T = timer.initial(S().ui.cat, cfg());
      saveTimer();
      return { tasks: data.tasks.length, sessions: data.sessions.length };
    },
    reloadFromStorage() {
      store.reload();
      T = timer.restore(store.loadTimer(), cfg(), S().ui.cat);
      bus.emit("state:changed", { slices: ["all"], external: true });
    },
  };
  return api;
}
