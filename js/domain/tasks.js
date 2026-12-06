import { cleanTask } from "../core/schema.js";

export const newId = (now = Date.now(), rnd = Math.random) => now * 1000 + Math.floor(rnd() * 1000);
const renumber = list => list.map((t, i) => ({ ...t, order: i }));

export function addTask(tasks, fields, id) {
  const t = cleanTask({ ...fields, id, done: false, sessions: 0, minutes: 0 }, tasks.length, new Set(tasks.map(x => x.id)));
  return t.text.trim() ? [...tasks, t] : tasks;
}
export function updateTask(tasks, id, patch) {
  return tasks.map(old => {
    if (old.id !== id) return old;
    const next = cleanTask({ ...old, ...patch, id: old.id }, old.order, new Set());
    return { ...next, text: next.text.trim() ? next.text : old.text };
  });
}
export const toggleDone = (tasks, id) => tasks.map(t => (t.id === id ? { ...t, done: !t.done } : t));
export function removeTask(tasks, id) {
  const index = tasks.findIndex(t => t.id === id);
  if (index < 0) return { tasks, removed: null, index };
  return { tasks: renumber(tasks.filter(t => t.id !== id)), removed: tasks[index], index };
}
export function restoreTask(tasks, task, index) {
  const next = [...tasks];
  next.splice(Math.min(index, next.length), 0, task);
  return renumber(next);
}
export function addProgress(tasks, id, minutes) {
  let hit = null;
  const next = tasks.map(t => (t.id === id ? (hit = { ...t, sessions: t.sessions + 1, minutes: t.minutes + minutes }) : t));
  return { tasks: next, task: hit };
}
export const estimateReached = t => !!t && !t.done && t.estimate > 0 && t.sessions >= t.estimate;

/** Today = high priority or due today/overdue. Everything else open is Backlog. */
export function sections(tasks, today, filter = "all") {
  const shown = tasks.filter(t => filter === "all" || t.cat === filter);
  const open = shown.filter(t => !t.done);
  const isToday = t => t.priority === "high" || (t.due !== null && t.due <= today);
  const rank = t => (t.priority === "high" ? 0 : 1);
  return { today: open.filter(isToday).sort((a, b) => rank(a) - rank(b)), backlog: open.filter(t => !isToday(t)), done: shown.filter(t => t.done) };
}
export function nextOpen(tasks, today) {
  const s = sections(tasks, today);
  return s.today[0] ?? s.backlog[0] ?? null;
}
export function moveTask(tasks, id, dir, visibleIds) {
  const i = visibleIds.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= visibleIds.length) return tasks;
  const a = tasks.findIndex(t => t.id === id), b = tasks.findIndex(t => t.id === visibleIds[j]);
  const next = [...tasks];
  [next[a], next[b]] = [next[b], next[a]];
  return renumber(next);
}
