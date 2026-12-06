// Renders the "Lock In" block for an Obsidian daily note and merges it without touching anything else.
import { CAT_LABEL, CATS } from "../core/cats.js";
import { fmtMin, hhmm } from "../core/time.js";

export const START = "<!-- lockin:start -->", END = "<!-- lockin:end -->";
const safe = s => String(s ?? "").replace(/<!--|-->/g, "").replace(/\s+/g, " ").trim();
const total = o => Object.values(o).reduce((a, b) => a + b, 0);

export function renderBlock({ day, sessions, tasks, goal }) {
  const mine = sessions.filter(s => s.day === day);
  if (!mine.length) return "";
  const minutes = mine.reduce((a, s) => a + total(s.byCat), 0), n = mine.reduce((a, s) => a + s.n, 0);
  const cats = {}, worked = new Map();
  for (const s of mine) {
    for (const [c, v] of Object.entries(s.byCat)) cats[c] = (cats[c] ?? 0) + v;
    for (const [id, e] of Object.entries(s.byTask)) worked.set(id, { name: e.name, minutes: (worked.get(id)?.minutes ?? 0) + e.minutes });
  }
  const lines = [START, "## Lock In", `- Focus: ${minutes} min across ${n} session${n === 1 ? "" : "s"}${goal ? ` (goal ${goal} min, ${Math.min(100, Math.round((minutes / goal) * 100))}%)` : ""}`];
  lines.push(`- By category: ${CATS.filter(c => cats[c]).map(c => `${CAT_LABEL[c]} ${fmtMin(cats[c])}`).join(", ")}`);
  if (worked.size) {
    lines.push("### Tasks worked");
    for (const [id, w] of worked) lines.push(`- [${tasks.find(t => String(t.id) === id)?.done ? "x" : " "}] ${safe(w.name) || "Task"} (${fmtMin(w.minutes)})`);
  }
  const timed = mine.filter(s => !s.legacy);
  if (timed.length) {
    lines.push("### Sessions");
    for (const s of timed) lines.push(`- ${hhmm(s.start)}-${hhmm(s.end)} · ${CAT_LABEL[s.cat]}${s.taskId != null && s.byTask[s.taskId]?.name ? ` · ${safe(s.byTask[s.taskId].name)}` : ""}`);
  }
  lines.push(END);
  return lines.join("\n");
}

/** Replaces only the marked block (the last one). Everything else in the note is left exactly as it was. */
export function mergeNote(existing, block, day) {
  if (!block) return existing;
  const a = existing.lastIndexOf(START), b = a === -1 ? -1 : existing.indexOf(END, a);
  if (a !== -1 && b > a) return existing.slice(0, a) + block + existing.slice(b + END.length);
  const base = existing.trim() ? existing.replace(/\s*$/, "\n\n") : `# ${day}\n\n`;
  return `${base}${block}\n`;
}
