// Versioned persistence. One localStorage key per slice so a big session log never rewrites tasks.
// Legacy v1 data ("lockin") is migrated once and the original is left untouched as a rollback.
import { migrate, SCHEMA_VERSION } from "./schema.js";

export const KEYS = { prefs: "lockin:v2:prefs", tasks: "lockin:v2:tasks", sessions: "lockin:v2:sessions", timer: "lockin:v2:timer" };
const LEGACY = "lockin", LEGACY_BACKUP = "lockin:v1:backup";
const PREF_SLICES = ["settings", "durations", "ui"];

export const memoryStorage = () => {
  const m = new Map();
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, String(v)), removeItem: k => void m.delete(k) };
};

export function createStore({ storage, bus }) {
  const read = key => { try { const v = storage.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; } };
  const write = (key, value) => {
    try { storage.setItem(key, JSON.stringify(value)); return true; }
    catch (error) { bus.emit("store:error", { key, error }); return false; }
  };
  const persist = slice => {
    if (slice === "tasks") return write(KEYS.tasks, state.tasks);
    if (slice === "sessions") return write(KEYS.sessions, state.sessions);
    return write(KEYS.prefs, { settings: state.settings, durations: state.durations, ui: state.ui });
  };
  const persistAll = () => ["prefs", "tasks", "sessions"].forEach(persist);
  const slicesOf = patch => [...new Set(Object.keys(patch).map(k => (PREF_SLICES.includes(k) ? "prefs" : k)))];

  function load() {
    const prefs = read(KEYS.prefs), tasks = read(KEYS.tasks), sessions = read(KEYS.sessions);
    if (prefs || tasks || sessions) return migrate({ version: SCHEMA_VERSION, ...prefs, tasks: tasks ?? [], sessions: sessions ?? [] });
    let legacy = null;
    try { legacy = storage.getItem(LEGACY); } catch { /* storage unavailable */ }
    let data;
    try { data = migrate(legacy ? JSON.parse(legacy) : {}); } catch { data = migrate({}); }
    if (legacy && storage.getItem(LEGACY_BACKUP) === null) try { storage.setItem(LEGACY_BACKUP, legacy); } catch { /* quota */ }
    return data;
  }

  let state = load();
  if (!read(KEYS.prefs)) persistAll();

  return {
    get state() { return state; },
    set(patch) {
      Object.assign(state, patch);
      slicesOf(patch).forEach(persist);
      bus.emit("state:changed", { slices: Object.keys(patch) });
    },
    replaceAll(data) { state = migrate(data); persistAll(); bus.emit("state:changed", { slices: ["all"] }); },
    reload() { state = load(); },
    loadTimer: () => read(KEYS.timer),
    saveTimer: t => write(KEYS.timer, t),
    clearTimer() { try { storage.removeItem(KEYS.timer); } catch { /* ignore */ } },
  };
}
