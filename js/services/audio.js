// End-of-session sounds: custom files live in IndexedDB; a synthesized chime is the fallback.
import { kv } from "../core/idb.js";

export const SLOTS = ["focus", "break"];
const MAX_FILE = 5 * 1024 * 1024;

export function createAudio({ getSettings }) {
  const db = typeof indexedDB === "undefined" ? null : kv("lockin-sounds");
  const els = {};
  let ctx, stopTimer = 0;

  const stop = () => { clearTimeout(stopTimer); for (const a of Object.values(els)) { try { a.pause(); a.currentTime = 0; } catch { /* ignore */ } } };
  const drop = slot => { if (els[slot]) { try { els[slot].pause(); } catch { /* ignore */ } URL.revokeObjectURL(els[slot].src); delete els[slot]; } };

  async function load(slot) {
    drop(slot);
    try {
      const rec = await db?.get(slot);
      if (!rec) return false;
      const a = new Audio(URL.createObjectURL(rec.blob));
      a.preload = "auto";
      els[slot] = a;
      return true;
    } catch { return false; }
  }
  const loadAll = () => Promise.all(SLOTS.map(load));

  async function save(slot, file) {
    if (!db) throw new Error("Saving sounds is not supported in this browser.");
    if (file.size > MAX_FILE) throw new RangeError("That sound is larger than 5 MB.");
    if (file.type && !file.type.startsWith("audio/")) throw new TypeError("Pick an audio file.");
    await db.set(slot, { blob: file, name: file.name.slice(0, 80) });
    await load(slot);
    try { await navigator.storage?.persist?.(); } catch { /* best effort */ }
    return file.name.slice(0, 80);
  }
  async function remove(slot) { stop(); try { await db?.del(slot); } catch { /* ignore */ } drop(slot); }
  const clear = () => Promise.all(SLOTS.map(remove));

  async function playFile(slot) {
    const a = els[slot];
    stop();
    a.volume = getSettings().vol / 100;
    a.currentTime = 0;
    await a.play();
    addEventListener("pointerdown", stop, { once: true });
    stopTimer = setTimeout(stop, getSettings().sndMax * 1000);
  }
  function beep() {
    try {
      ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") ctx.resume();
      const v = getSettings().vol / 100;
      [660, 880, 1100].forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.18;
        o.frequency.value = f; o.type = "sine";
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.25 * v + 0.0001, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g).connect(ctx.destination);
        o.start(t); o.stop(t + 0.55);
      });
    } catch { /* audio unavailable */ }
  }
  return {
    load, loadAll, save, remove, clear, stop, has: slot => !!els[slot], supported: !!db,
    chime(slot) { if (!getSettings().sound) return; if (els[slot]) playFile(slot).catch(beep); else beep(); },
    test(slot) { if (els[slot]) playFile(slot).catch(beep); else beep(); },
    /** Must run inside a user gesture once so later alerts are allowed to play. */
    unlock() {
      try { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); } catch { /* ignore */ }
      for (const a of Object.values(els)) { const vol = a.volume; a.volume = 0; a.play().then(() => { a.pause(); a.currentTime = 0; a.volume = vol; }).catch(() => { a.volume = vol; }); }
    },
  };
}
