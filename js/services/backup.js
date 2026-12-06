// Export/import. Import is the main attack surface, so it is size-capped and always re-validated by migrate().
import { migrate, SCHEMA_VERSION } from "../core/schema.js";

export const MAX_BYTES = 5 * 1024 * 1024;
export const fileName = (day) => `lock-in-backup-${day}.json`;

export function serialize(state, now = new Date()) {
  const { settings, durations, tasks, sessions, ui } = state;
  return JSON.stringify({ app: "lock-in", exportedAt: now.toISOString(), data: { version: SCHEMA_VERSION, settings, durations, tasks, sessions, ui } }, null, 2);
}

/** Returns clean v2 data or throws. Nothing is applied here, so a bad file can never half-restore. */
export function parse(text) {
  if (typeof text !== "string" || text.length > MAX_BYTES) throw new RangeError("That file is too large to be a Lock In backup.");
  let obj;
  try { obj = JSON.parse(text); } catch { throw new SyntaxError("That file is not valid JSON."); }
  if (!obj || typeof obj !== "object" || obj.app !== "lock-in" || !obj.data) throw new TypeError("That file is not a Lock In backup.");
  return migrate(obj.data);
}
