// Keeps the screen on while a timer runs. Holds at most one lock and re-acquires after the tab returns.
export function createWakeLock() {
  let lock = null, wanted = false;
  async function acquire() {
    try { if (wanted && !lock && document.visibilityState === "visible" && navigator.wakeLock) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); } } catch { lock = null; }
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") acquire(); });
  return {
    sync(shouldHold) { wanted = shouldHold; if (wanted) acquire(); else if (lock) { lock.release().catch(() => {}); lock = null; } },
  };
}
