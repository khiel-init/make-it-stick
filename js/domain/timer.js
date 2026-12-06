// Pure timer state machine. Time is always passed in, so every rule is deterministic to test.
import { CATS } from "../core/cats.js";

export const isLong = (s, c) => s.cycle > 0 && s.cycle % c.lbEvery === 0;
export const total = (s, c) => (s.phase === "focus" ? c.dur[s.cat].f : isLong(s, c) ? c.lb : c.dur[s.cat].b) * 60000;
export const label = (s, c) => (s.phase === "focus" ? (s.cat === "med" ? "Meditate" : "Focus") : isLong(s, c) ? "Long break" : "Break");
export const remaining = (s, now) => (s.running ? Math.max(0, s.end - now) : s.left);
export const due = (s, now) => s.running && now >= s.end;
export const isFresh = (s, c) => !s.running && s.left >= total(s, c);

const fresh = (s, c) => ({ ...s, running: false, end: 0, startedAt: 0, left: total(s, c) });
export const initial = (cat, c) => fresh({ cat, phase: "focus", cycle: 0 }, c);
export const refresh = (s, c) => (s.running ? s : { ...s, left: total(s, c) });
export const reset = fresh;
export const skip = (s, c) => fresh({ ...s, phase: s.phase === "focus" ? "break" : "focus" }, c);
export const setCat = (cat, c) => initial(cat, c);

export function start(s, c, now) {
  if (s.running) return s;
  const left = s.left > 0 ? s.left : total(s, c);
  const begins = s.phase === "focus" && left >= total(s, c);
  return { ...s, running: true, left, end: now + left, startedAt: begins ? now : s.startedAt };
}
export const pause = (s, now) => (s.running ? { ...s, running: false, left: Math.max(0, s.end - now) } : s);

/** Ends the current phase. A finished focus phase yields a session descriptor (id is deterministic). */
export function complete(s, c) {
  if (s.phase === "break") return { state: fresh({ ...s, phase: "focus" }, c), session: null };
  const minutes = c.dur[s.cat].f;
  const session = { id: `s${s.end}`, start: s.startedAt || s.end - minutes * 60000, end: s.end, cat: s.cat, minutes };
  return { state: fresh({ ...s, phase: "break", cycle: s.cycle + 1 }, c), session };
}

/** Rebuilds a saved timer; anything malformed falls back to a fresh timer. */
export function restore(raw, c, fallbackCat) {
  const ok = raw && typeof raw === "object" && CATS.includes(raw.cat) && ["focus", "break"].includes(raw.phase)
    && typeof raw.running === "boolean" && [raw.end, raw.left, raw.cycle, raw.startedAt].every(Number.isFinite);
  if (!ok) return initial(fallbackCat, c);
  return { cat: raw.cat, phase: raw.phase, running: raw.running, end: raw.end, left: Math.max(0, raw.left), cycle: Math.max(0, Math.floor(raw.cycle)), startedAt: raw.startedAt };
}
