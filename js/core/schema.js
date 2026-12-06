// Pure data rules for Lock In: v1 -> v2 migration and import validation.
// No DOM, no storage, so the same code protects boot, upgrade and restore.
export const SCHEMA_VERSION = 2;
import { CATS } from "./cats.js";
export { CATS };
const DEFAULT_DURATIONS = { read: [25, 5], ex: [25, 5], proj: [50, 10], med: [10, 2] };
const MAX_TEXT = 120;

const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const int = (v, d = 0) => (Number.isFinite(+v) && +v >= 0 ? Math.round(+v) : d);
const clamp = (v, lo, hi, d) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d);
const cat = v => (CATS.includes(v) ? v : "read");
const isDay = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isHex = v => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

export function cleanTask(t, i, seen) {
  let id = int(t.id, Date.now() + i);
  while (seen.has(id)) id++;
  seen.add(id);
  return {
    id, text: String(t.text ?? "").slice(0, MAX_TEXT), cat: cat(t.cat), done: t.done === true,
    priority: t.priority === "high" ? "high" : "low", due: isDay(t.due) ? t.due : null,
    estimate: clamp(t.estimate, 0, 99, 0), notes: String(t.notes ?? "").slice(0, 2000),
    sessions: int(t.sessions ?? t.p), minutes: int(t.minutes ?? t.m), order: i,
  };
}

function cleanDurations(cfg) {
  const out = {};
  for (const c of CATS) {
    const [f, b] = DEFAULT_DURATIONS[c], src = isObj(cfg) && isObj(cfg[c]) ? cfg[c] : {};
    out[c] = { f: clamp(src.f, 1, 180, f), b: clamp(src.b, 1, 60, b) };
  }
  return out;
}

function cleanByTask(src) {
  const out = {};
  if (!isObj(src)) return out;
  for (const [id, e] of Object.entries(src).slice(0, 5000)) {
    if (isObj(e)) out[String(id).slice(0, 20)] = { name: String(e.name ?? "").slice(0, MAX_TEXT), cat: cat(e.cat), minutes: int(e.minutes) };
  }
  return out;
}

function cleanSettings(s) {
  const out = { colors: {}, snd: {} };
  if (!isObj(s)) return out;
  for (const [k, v] of Object.entries(s)) {
    if (k === "colors" && isObj(v)) for (const c of CATS) { if (isHex(v[c])) out.colors[c] = v[c]; }
    else if (k === "snd" && isObj(v)) for (const slot of ["focus", "break"]) { if (typeof v[slot] === "string") out.snd[slot] = v[slot].slice(0, 200); }
    else if (["string", "number", "boolean"].includes(typeof v)) out[k] = typeof v === "string" ? v.slice(0, 40) : v;
  }
  return out;
}

// v1 only kept per-day totals, so exact session times cannot be rebuilt.
// Each day becomes one "legacy" record that keeps every minute and session count.
function legacyFromStats(stats) {
  if (!isObj(stats)) return [];
  return Object.keys(stats).filter(isDay).sort().map(day => {
    const d = isObj(stats[day]) ? stats[day] : {}, byCat = {};
    for (const c of CATS) if (int(d[c])) byCat[c] = int(d[c]);
    const v1Tasks = Object.entries(isObj(d.t) ? d.t : {}).filter(([, e]) => isObj(e)).map(([id, e]) => [id, { name: e.n, cat: e.c, minutes: e.m }]);
    return { id: `legacy-${day}`, legacy: true, day, n: int(d.n), byCat, byTask: cleanByTask(Object.fromEntries(v1Tasks)) };
  });
}

function normalizeV2(d) {
  const seen = new Set();
  const tasks = (Array.isArray(d.tasks) ? d.tasks : []).filter(isObj).map((t, i) => cleanTask(t, i, seen)).filter(t => t.text.trim());
  const sessions = (Array.isArray(d.sessions) ? d.sessions : []).filter(isObj).filter(s => isDay(s.day)).map(s => ({
    id: String(s.id ?? "").slice(0, 60), legacy: s.legacy === true, day: s.day, n: int(s.n),
    byCat: isObj(s.byCat) ? Object.fromEntries(CATS.filter(c => int(s.byCat[c])).map(c => [c, int(s.byCat[c])])) : {},
    byTask: cleanByTask(s.byTask),
    ...(s.legacy === true ? {} : { start: int(s.start), end: int(s.end), cat: cat(s.cat), minutes: int(s.minutes), taskId: s.taskId == null ? null : int(s.taskId) }),
  }));
  const ui = isObj(d.ui) ? d.ui : {};
  return {
    version: SCHEMA_VERSION, settings: cleanSettings(d.settings), durations: cleanDurations(d.durations), tasks, sessions,
    ui: { cat: cat(ui.cat), activeTaskId: tasks.some(t => t.id === ui.activeTaskId && !t.done) ? ui.activeTaskId : null },
  };
}

function migrateV1(raw) {
  const seen = new Set();
  const tasks = (Array.isArray(raw.tasks) ? raw.tasks : []).filter(isObj).map((t, i) => cleanTask(t, i, seen)).filter(t => t.text.trim());
  return {
    version: SCHEMA_VERSION, settings: cleanSettings(raw.set), durations: cleanDurations(raw.cfg), tasks,
    sessions: legacyFromStats(raw.stats),
    ui: { cat: cat(raw.cat), activeTaskId: tasks.some(t => t.id === raw.active && !t.done) ? raw.active : null },
  };
}

/** Accepts v1 or v2 data, returns clean v2. Throws TypeError on anything that is not a Lock In object. */
export function migrate(raw) {
  if (!isObj(raw)) throw new TypeError("Lock In data must be an object");
  if (raw.version !== undefined && raw.version !== SCHEMA_VERSION) throw new TypeError(`Unsupported data version: ${raw.version}`);
  return raw.version === SCHEMA_VERSION ? normalizeV2(raw) : migrateV1(raw);
}
