export const DEFAULTS = {
  theme: "auto", scale: 1, bg: 100, shapes: true, grain: true, motion: true,
  auto: false, autoNext: true, sound: true, vol: 70, vib: true, notif: false, wake: true,
  lb: 15, lbEvery: 4, sndMax: 15, goal: 100, obsidian: false, vaultFolder: "04-Daily", colors: {}, snd: {},
};
const LIMITS = { scale: [0.9, 1.12], bg: [0, 100], vol: [0, 100], lb: [5, 60], lbEvery: [2, 8], sndMax: [3, 60], goal: [10, 720] };
export const withDefaults = s => ({ ...DEFAULTS, ...s, colors: { ...s?.colors }, snd: { ...s?.snd } });

/** A vault-relative folder: 1-3 plain segments, no "..", no characters Windows forbids. */
export function cleanFolder(v) {
  const parts = String(v ?? "").split(/[\\/]+/).map(p => p.trim()).filter(p => p && p !== "." && p !== ".." && !/[:*?"<>|]/.test(p));
  const out = parts.slice(0, 3).join("/").slice(0, 40);
  return out || DEFAULTS.vaultFolder;
}
export function normalizeSetting(key, value) {
  if (key === "vaultFolder") return cleanFolder(value);
  const lim = LIMITS[key];
  if (!lim) return value;
  const n = Number.isFinite(+value) ? +value : lim[0];
  const clamped = Math.min(lim[1], Math.max(lim[0], n));
  return key === "scale" ? clamped : Math.round(clamped);
}
