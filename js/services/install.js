export function createInstaller(onChange) {
  let deferred = null;
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; onChange(); });
  addEventListener("appinstalled", () => { deferred = null; onChange(); });
  return {
    standalone,
    canPrompt: () => !!deferred,
    visible: () => !standalone(),
    async prompt() { if (!deferred) return false; deferred.prompt(); try { await deferred.userChoice; } catch { /* dismissed */ } deferred = null; onChange(); return true; },
  };
}
