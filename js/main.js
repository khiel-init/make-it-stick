// Composition root: builds every module once and wires them to the event bus. No business logic lives here.
import { createBus } from "./core/bus.js";
import { createStore, memoryStorage } from "./core/store.js";
import { createApp } from "./app/controller.js";
import { createAudio } from "./services/audio.js";
import { vibrate, showNotification } from "./services/notify.js";
import { createWakeLock } from "./services/wakelock.js";
import { createInstaller } from "./services/install.js";
import { createVault } from "./services/obsidian.js";
import { createVaultSync } from "./services/vault-sync.js";
import { startTabSync } from "./services/tabsync.js";
import { download } from "./services/files.js";
import * as backup from "./services/backup.js";
import { CATS, CAT_SHORT } from "./core/cats.js";
import { $, $$ } from "./ui/dom.js";
import { mountIcons } from "./ui/icons.js";
import { createToast } from "./ui/toast.js";
import { wireBackdrop } from "./ui/dialog.js";
import { applyLook } from "./ui/look.js";
import { mountFocus } from "./ui/focus-view.js";
import { mountTasks } from "./ui/tasks-view.js";
import { mountInsights } from "./ui/insights-view.js";
import { mountSettings } from "./ui/settings-view.js";
import { mountPalette } from "./ui/palette.js";

const bus = createBus();
let storage, degraded = false;
try { storage = window.localStorage; storage.setItem("lockin:probe", "1"); storage.removeItem("lockin:probe"); } catch { storage = memoryStorage(); degraded = true; }

const store = createStore({ storage, bus });
const app = createApp({ store, bus });
const settings = () => app.read().settings;
const toast = createToast();
const audio = createAudio({ getSettings: settings });
const vault = createVault();
const vaultSync = createVaultSync({ app, vault, bus });
const wake = createWakeLock();
const installer = createInstaller(() => renderInstall());

mountIcons();
wireBackdrop();

/* ---- tabs and focus mode ---- */
function setTab(tab) {
  document.body.dataset.tab = tab;
  $$(".nav [data-tab]").forEach(b => b.setAttribute("aria-current", String(b.dataset.tab === tab)));
}
const focusMode = {
  get on() { return document.body.classList.contains("focus"); },
  set(on) { document.body.classList.toggle("focus", on); $("#focusBtn").setAttribute("aria-pressed", String(on)); },
  toggle() { this.set(!this.on); },
};

/* ---- views ---- */
const focus = mountFocus({ app, audio, focusMode });
const tasks = mountTasks({ app });
const insights = mountInsights({ app });
const settingsView = mountSettings({ app, audio, vault, vaultSync, toast, installer });

/* ---- install button ---- */
function renderInstall() {
  $("#instBtn").hidden = !installer.visible();
  $("#instBtn").classList.toggle("ready", installer.canPrompt());
}
$("#instBtn").addEventListener("click", async () => {
  if (await installer.prompt()) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  $("#itxt").textContent = ios ? "In Safari, tap the Share button, then “Add to Home Screen”." : "Open your browser menu and choose “Install app” or “Add to Home screen”.";
  $("#idlg").showModal();
});
$("#ix").addEventListener("click", () => $("#idlg").close());

/* ---- render pipeline: many events in one tick produce one render ---- */
let queued = false;
function renderAll() {
  queued = false;
  const s = app.read();
  applyLook(s.settings);
  focus.render(); tasks.render(); insights.render();
  wake.sync(s.timer.running && s.settings.wake);
}
bus.on("state:changed", () => { if (!queued) { queued = true; queueMicrotask(renderAll); } });

/* ---- the event spine: what happens when a phase ends ---- */
let pending = null;
bus.on("session:completed", p => { pending = p; });
bus.on("phase:finished", ({ phase, cat }) => {
  const s = settings();
  let message = phase === "focus" ? (cat === "med" ? "Meditation complete. Breathe out." : "Session complete. Time for a break.") : "Break over. Lock in.";
  let opts = {};
  if (phase === "focus" && pending) {
    const task = pending.task;
    if (pending.estimateReached && task) { message = `Estimate reached for “${task.text}”.`; opts = { action: { label: "Mark done", run: () => app.toggleDone(task.id) } }; }
    else if (pending.milestones.some(m => m.type === "goal")) message = "Daily goal reached. Great work.";
    else { const st = pending.milestones.find(m => m.type === "streak"); if (st) message = `${st.days}-day streak. Keep going.`; }
  }
  pending = null;
  audio.chime(phase === "focus" ? "focus" : "break");
  vibrate(s);
  showNotification(s, message);
  toast(message, opts);
});
bus.on("toast", ({ message, action, ms }) => toast(message, { action, ms }));
bus.on("store:error", () => toast("Couldn’t save to this browser. Export a backup now (Settings → Data).", { ms: 9000 }));

/* ---- command palette and shortcuts ---- */
const palette = mountPalette({
  getCommands() {
    const v = app.timerView();
    return [
      { label: v.running ? "Pause timer" : "Start timer", hint: "Space", run: () => { audio.unlock(); app.toggle(); } },
      { label: "Skip to next phase", run: () => app.skip() },
      { label: "Reset timer", run: () => app.reset() },
      ...CATS.map(c => ({ label: `Switch to ${CAT_SHORT[c]}`, run: () => app.setCat(c) })),
      { label: focusMode.on ? "Leave focus mode" : "Enter focus mode", hint: "F", run: () => focusMode.toggle() },
      { label: "New task", hint: "N", run: () => { setTab("tasks"); tasks.focusAdd(); } },
      { label: "Go to Focus", run: () => setTab("focus") }, { label: "Go to Tasks", run: () => setTab("tasks") }, { label: "Go to Insights", run: () => setTab("insights") },
      { label: "Open settings", run: () => settingsView.open() },
      { label: "Toggle dark / light theme", run: () => app.setSetting("theme", document.documentElement.dataset.theme === "light" ? "dark" : "light") },
      { label: "Export backup", run: () => download(backup.fileName(app.read().today), app.exportBackup()) },
      { label: "Download today’s Obsidian note", run: () => toast(vaultSync.downloadDay() ? "Note downloaded." : "No sessions today yet.") },
      { label: "Sync Obsidian daily note", run: async () => { const r = await vaultSync.syncDay({ interactive: true }); toast(r === "ok" ? "Daily note updated." : r === "not-connected" ? "Connect a vault in Settings first." : "Nothing to sync."); } },
    ];
  },
});
addEventListener("keydown", e => {
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); palette.open(); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
  if (e.key === "/") { e.preventDefault(); palette.open(); }
  else if (e.key === " " && e.target.tagName !== "BUTTON") { e.preventDefault(); audio.unlock(); app.toggle(); }
  else if (e.key === "f" || e.key === "F") focusMode.toggle();
  else if (e.key === "Escape" && focusMode.on) focusMode.set(false);
  else if (e.key === "n" || e.key === "N") { e.preventDefault(); setTab("tasks"); tasks.focusAdd(); }
});
$("#palBtn").addEventListener("click", () => palette.open());
$("#focusBtn").addEventListener("click", () => focusMode.toggle());
$("#setBtn").addEventListener("click", () => settingsView.open());
$("#navSet").addEventListener("click", () => settingsView.open());
$$(".nav [data-tab]").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));

/* ---- start ---- */
renderInstall();
renderAll();
const boot = app.boot();
if (boot.recovered) toast("A session finished while the app was closed. It was counted.", { ms: 6000 });
if (degraded) toast("This browser blocks storage, so nothing will be saved after you close the tab.", { ms: 9000 });
audio.loadAll();
vault.load().then(() => { if (settingsView.isOpen()) settingsView.render(); });
startTabSync(app);
const tick = () => { app.tick(); focus.paint(); };
setInterval(tick, 250);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") tick(); });

/* ---- offline + updates ---- */
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadController && !reloading) { reloading = true; location.reload(); } });
  navigator.serviceWorker.register("sw.js").then(reg => {
    const offer = worker => toast("Update ready.", { action: { label: "Reload", run: () => worker.postMessage({ type: "SKIP_WAITING" }) }, ms: 12000 });
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const worker = reg.installing;
      worker?.addEventListener("statechange", () => { if (worker.state === "installed" && navigator.serviceWorker.controller) offer(worker); });
    });
  }).catch(() => {});
}
