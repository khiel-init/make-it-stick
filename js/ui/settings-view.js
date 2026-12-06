import { $, $$, esc } from "./dom.js";
import { CATS, CAT_LABEL } from "../core/cats.js";
import { confirmDialog } from "./dialog.js";
import { download, pickFile } from "../services/files.js";
import * as backup from "../services/backup.js";
import { requestNotifications, notificationsSupported } from "../services/notify.js";
import { SLOTS } from "../services/audio.js";

const SLOT_LABEL = { focus: "Focus end sound", break: "Break end sound" };
const HEX = { read: "#FFB454", ex: "#6CB6FF", proj: "#B590FF", med: "#4FE3C8" };

export function mountSettings({ app, audio, vault, vaultSync, toast, installer }) {
  const dlg = $("#dlg"), box = $("#db");
  const val = k => app.read().settings[k];
  const seg = (k, label, opts) => `<div class="col"><span>${label}</span><div class="seg" role="group" aria-label="${label}">${opts.map(([v, l]) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${String(val(k)) === String(v)}">${l}</button>`).join("")}</div></div>`;
  const sw = (k, label, hint = "") => `<div class="row"><span id="l-${k}">${label}${hint ? `<br><span class="hintx">${hint}</span>` : ""}</span><button class="sw" type="button" role="switch" data-k="${k}" aria-checked="${!!val(k)}" aria-labelledby="l-${k}"></button></div>`;
  const num = (k, label, min, max) => `<div class="row"><label for="n-${k}">${label}</label><input id="n-${k}" type="number" inputmode="numeric" data-k="${k}" min="${min}" max="${max}" value="${val(k)}"></div>`;
  const range = (k, label) => `<div class="col"><label for="r-${k}">${label}: <output>${val(k)}</output></label><input id="r-${k}" type="range" data-k="${k}" min="0" max="100" step="5" value="${val(k)}"></div>`;
  const btn = (x, label, cls = "") => `<button class="btn ${cls}" type="button" data-x="${x}">${label}</button>`;

  function sounds() {
    return SLOTS.map(slot => `<div class="col"><span>${SLOT_LABEL[slot]}</span><span class="snm">${esc(val("snd")[slot] ?? "Built-in chime")}</span><div class="acts"><button class="btn" type="button" data-s="pick" data-slot="${slot}">Choose file</button><button class="btn" type="button" data-s="test" data-slot="${slot}">Play</button>${val("snd")[slot] ? `<button class="btn" type="button" data-s="rm" data-slot="${slot}">Remove</button>` : ""}</div></div>`).join("");
  }
  function vaultBlock() {
    const s = app.read().settings;
    if (!vault.supported()) return `<div class="col"><p class="hintx">This browser cannot write into a folder. Use the download button; on desktop Chrome or Edge you can connect your vault.</p></div>${btn("vault-download", "Download today’s note (.md)")}`;
    if (!vault.connected()) return `<div class="col"><p class="hintx">Connect your vault folder once. Lock In adds a marked “Lock In” block to your daily note and never touches the rest of it.</p></div>${btn("vault-connect", "Connect vault folder")}${btn("vault-download", "Download today’s note (.md)")}`;
    return `<div class="row"><span>Vault: <b>${esc(vault.name())}</b></span></div>${sw("obsidian", "Update my daily note after every session")}
<div class="row"><label for="n-vf">Daily notes folder</label><input id="n-vf" class="wide" data-k="vaultFolder" value="${esc(s.vaultFolder)}" maxlength="40"></div>
<div class="acts">${btn("vault-sync", "Sync now")}${btn("vault-download", "Download note")}${btn("vault-disconnect", "Disconnect")}</div>`;
  }
  function render() {
    const s = app.read(), top = box.scrollTop;
    box.innerHTML = `
<div><h3>Appearance</h3>${seg("theme", "Theme", [["auto", "Auto"], ["dark", "Dark"], ["light", "Light"]])}${seg("scale", "Interface size", [[0.9, "Small"], [1, "Normal"], [1.12, "Large"]])}${range("bg", "Background")}${sw("shapes", "Background shapes")}${sw("grain", "Grain texture")}${sw("motion", "Animate background")}
<div class="col"><span>Category colours</span>${CATS.map(c => `<div class="cp"><input type="color" data-cat="${c}" aria-label="${CAT_LABEL[c]} colour" value="${s.settings.colors[c] ?? HEX[c]}"><span>${CAT_LABEL[c]}</span></div>`).join("")}${btn("reset-colors", "Reset colours")}</div></div>
<div><h3>Timer</h3><div class="col"><div class="dr"><span></span><span class="h">Focus</span><span class="h">Break</span></div>${CATS.map(c => `<div class="dr"><span>${CAT_LABEL[c]}</span><input type="number" inputmode="numeric" data-cat="${c}" data-w="f" min="1" max="180" value="${s.durations[c].f}" aria-label="${CAT_LABEL[c]} focus minutes"><input type="number" inputmode="numeric" data-cat="${c}" data-w="b" min="1" max="60" value="${s.durations[c].b}" aria-label="${CAT_LABEL[c]} break minutes"></div>`).join("")}</div>
${num("lb", "Long break (min)", 5, 60)}${num("lbEvery", "Long break after (sessions)", 2, 8)}${sw("auto", "Auto-start the next phase")}${sw("autoNext", "Pick the next task automatically", "After a break, the top Today task is selected")}</div>
<div><h3>Goals</h3>${num("goal", "Daily focus goal (min)", 10, 720)}</div>
<div><h3>Alerts</h3>${sw("sound", "Sound")}${sounds()}${range("vol", "Volume")}${num("sndMax", "Max sound length (sec)", 3, 60)}${sw("vib", "Vibrate")}${notificationsSupported() ? sw("notif", "Notifications") : ""}${sw("wake", "Keep screen on while running")}</div>
<div><h3>Obsidian</h3>${vaultBlock()}</div>
<div><h3>Data</h3>${btn("export", "Export backup (.json)")}${btn("import", "Restore from backup…")}${btn("clear-done", "Clear completed tasks")}${btn("reset-settings", "Reset settings")}${btn("wipe", "Erase all data…", "danger")}<p class="hintx">Custom sounds stay in this browser and are not part of the backup.</p></div>
<div><h3>Shortcuts</h3><div class="keys"><kbd>Space</kbd><span>Start / pause</span><kbd>Ctrl K</kbd><span>Command palette (or <kbd>/</kbd>)</span><kbd>F</kbd><span>Focus mode</span><kbd>N</kbd><span>New task</span><kbd>Esc</kbd><span>Close / leave focus mode</span></div></div>
${installer.visible() ? `<div><h3>App</h3>${btn("install", "Install Lock in")}</div>` : ""}`;
    box.scrollTop = top;
  }

  box.addEventListener("click", async e => {
    const seg = e.target.closest(".seg button[data-k]"), swt = e.target.closest(".sw[data-k]"), x = e.target.closest("[data-x]"), snd = e.target.closest("[data-s]");
    if (seg) { app.setSetting(seg.dataset.k, seg.dataset.k === "scale" ? Number(seg.dataset.v) : seg.dataset.v); $$("button", seg.parentElement).forEach(b => b.setAttribute("aria-pressed", String(b === seg))); }
    else if (swt) {
      const on = swt.getAttribute("aria-checked") !== "true";
      if (swt.dataset.k === "notif" && on && !(await requestNotifications())) { toast("Notifications are blocked in this browser."); return; }
      swt.setAttribute("aria-checked", String(on));
      app.setSetting(swt.dataset.k, on);
    } else if (snd) await sound(snd.dataset.s, snd.dataset.slot);
    else if (x) await action(x.dataset.x);
  });
  box.addEventListener("input", e => {
    const t = e.target;
    if (t.type === "range") { app.setSetting(t.dataset.k, Number(t.value)); t.parentElement.querySelector("output").textContent = t.value; }
    else if (t.type === "color") app.setColor(t.dataset.cat, t.value);
  });
  box.addEventListener("change", e => {
    const t = e.target;
    if (t.dataset.w) app.setDuration(t.dataset.cat, t.dataset.w, t.value);
    else if (t.dataset.k && (t.type === "number" || t.dataset.k === "vaultFolder")) { app.setSetting(t.dataset.k, t.value); if (t.dataset.k === "vaultFolder") t.value = val("vaultFolder"); else t.value = val(t.dataset.k); }
  });

  async function sound(kind, slot) {
    if (kind === "test") return audio.test(slot);
    if (kind === "rm") { await audio.remove(slot); app.setSoundName(slot, null); return render(); }
    const file = await pickFile($("#snf"));
    if (!file) return;
    try { app.setSoundName(slot, await audio.save(slot, file)); audio.unlock(); audio.test(slot); render(); } catch (err) { toast(err.message); }
  }

  async function action(name) {
    if (name === "reset-colors") { CATS.forEach(c => app.setColor(c, null)); render(); }
    else if (name === "export") { download(backup.fileName(app.read().today), app.exportBackup()); toast("Backup downloaded."); }
    else if (name === "import") await restore();
    else if (name === "clear-done") { app.clearDone(); toast("Completed tasks cleared."); }
    else if (name === "reset-settings") { if (await confirmDialog({ title: "Reset settings?", body: "Durations, colours, sounds and options return to defaults. Tasks and history stay.", confirm: "Reset" })) { await audio.clear(); app.resetSettings(); render(); toast("Settings reset."); } }
    else if (name === "wipe") { if (await confirmDialog({ title: "Erase everything?", body: "All tasks, history and settings on this device are deleted. Export a backup first if you might want them back.", confirm: "Erase all", danger: true })) { await audio.clear(); app.wipe(); render(); toast("All data erased."); } }
    else if (name === "install") installer.prompt();
    else if (name === "vault-connect") { try { await vault.connect(); render(); toast("Vault connected."); } catch (err) { if (err.name !== "AbortError") toast(`Could not connect: ${err.message}`); } }
    else if (name === "vault-disconnect") { await vault.disconnect(); app.setSetting("obsidian", false); render(); }
    else if (name === "vault-sync") { const r = await vaultSync.syncDay({ interactive: true }); toast(r === "ok" ? "Daily note updated." : r === "empty" ? "No sessions today yet." : "Could not sync."); }
    else if (name === "vault-download") toast(vaultSync.downloadDay() ? "Note downloaded." : "No sessions today yet.");
  }

  async function restore() {
    const file = await pickFile($("#bkf"));
    if (!file) return;
    try {
      const text = await file.text(), data = backup.parse(text);
      const ok = await confirmDialog({ title: "Replace your data?", body: `This backup has ${data.tasks.length} tasks and ${data.sessions.length} session records. Everything currently on this device is replaced.`, confirm: "Restore", danger: true });
      if (!ok) return;
      const r = app.importBackup(text);
      render();
      toast(`Restored ${r.tasks} tasks and ${r.sessions} session records.`);
    } catch (err) { toast(err.message, { ms: 6000 }); }
  }

  const open = () => { render(); dlg.showModal(); };
  $("#dx").addEventListener("click", () => dlg.close());
  return { open, render, isOpen: () => dlg.open };
}
