// Keeps several open tabs consistent: another tab wrote our data, so reload it.
import { KEYS } from "../core/store.js";

export function startTabSync(app, target = window) {
  const mine = new Set(Object.values(KEYS));
  let queued = 0;
  target.addEventListener("storage", e => {
    if (!e.key || !mine.has(e.key)) return;
    clearTimeout(queued);
    queued = setTimeout(() => app.reloadFromStorage(), 40);
  });
}
