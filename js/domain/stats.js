// Everything here is derived from the session log and never stored.
import { addDays, weekday, daysBetween } from "../core/time.js";

export function byDay(sessions) {
  const days = new Map();
  for (const s of sessions) {
    const d = days.get(s.day) ?? { day: s.day, minutes: 0, n: 0, byCat: {} };
    for (const [c, v] of Object.entries(s.byCat)) { d.byCat[c] = (d.byCat[c] ?? 0) + v; d.minutes += v; }
    d.n += s.n;
    days.set(s.day, d);
  }
  return days;
}
export function summary(days, from, to) {
  const out = { minutes: 0, n: 0, byCat: {}, activeDays: 0 };
  for (const [day, d] of days) {
    if (day < from || day > to) continue;
    out.minutes += d.minutes; out.n += d.n; out.activeDays += d.n > 0 || d.minutes > 0 ? 1 : 0;
    for (const [c, v] of Object.entries(d.byCat)) out.byCat[c] = (out.byCat[c] ?? 0) + v;
  }
  return out;
}
export const lastDays = (days, today, n) => Array.from({ length: n }, (_, i) => {
  const day = addDays(today, i - n + 1);
  return { day, minutes: days.get(day)?.minutes ?? 0 };
});
export function streaks(days, today) {
  const active = day => { const d = days.get(day); return !!d && (d.n > 0 || d.minutes > 0); };
  let cursor = active(today) ? today : addDays(today, -1), current = 0;
  while (active(cursor)) { current++; cursor = addDays(cursor, -1); }
  const keys = [...days.keys()].filter(active).sort();
  let best = 0, run = 0;
  keys.forEach((k, i) => { run = i > 0 && daysBetween(keys[i - 1], k) === 1 ? run + 1 : 1; best = Math.max(best, run); });
  return { current, best: Math.max(best, current) };
}
/** weeks x 7 cells, Monday first, column by column. Future days are null. */
export function heatmap(days, today, weeks = 12) {
  const first = addDays(addDays(today, -weekday(today)), -7 * (weeks - 1));
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const day = addDays(first, i);
    return day > today ? null : { day, minutes: days.get(day)?.minutes ?? 0 };
  });
  const max = Math.max(1, ...cells.filter(Boolean).map(c => c.minutes));
  return cells.map(c => (c ? { ...c, level: c.minutes ? Math.max(1, Math.ceil((4 * c.minutes) / max)) : 0 } : null));
}
export function topTasks(sessions, from, to, limit = 5) {
  const m = new Map();
  for (const s of sessions) {
    if (s.day < from || s.day > to) continue;
    for (const [id, e] of Object.entries(s.byTask)) {
      const t = m.get(id) ?? { id, name: e.name, cat: e.cat, minutes: 0 };
      t.minutes += e.minutes;
      if (e.name) t.name = e.name;
      m.set(id, t);
    }
  }
  return [...m.values()].sort((a, b) => b.minutes - a.minutes).slice(0, limit);
}
export function bestDay(days) {
  let best = null;
  for (const d of days.values()) if (!best || d.minutes > best.minutes) best = d;
  return best;
}
