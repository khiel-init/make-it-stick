// Day keys are local "YYYY-MM-DD" strings. Date math runs at noon so DST never shifts a day.
const pad = n => String(n).padStart(2, "0");
const parse = key => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d, 12); };
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (key, n) => { const d = parse(key); d.setDate(d.getDate() + n); return dayKey(d); };
export const weekday = key => (parse(key).getDay() + 6) % 7; // Monday = 0
export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
export const clock = ms => { const s = Math.ceil(Math.max(0, ms) / 1000); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
export const fmtMin = m => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);
export const hhmm = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
