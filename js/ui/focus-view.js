import { $, $$, esc } from "./dom.js";
import { ic } from "./icons.js";
import { CATS, CAT_LABEL, CAT_SHORT } from "../core/cats.js";
import { clock, fmtMin } from "../core/time.js";
import * as stats from "../domain/stats.js";
import { progress } from "../domain/goals.js";

const CIRC = 2 * Math.PI * 116, GCIRC = 2 * Math.PI * 15;

export function mountFocus({ app, audio, focusMode }) {
  $("#ring").style.strokeDasharray = String(CIRC);
  $("#cats").innerHTML = CATS.map(c => `<button class="cat" type="button" data-c="${c}" style="--c:var(--${c})"><i></i>${CAT_LABEL[c]}</button>`).join("");
  let optionsKey = "";

  $("#cats").addEventListener("click", e => { const b = e.target.closest(".cat"); if (b) app.setCat(b.dataset.c); });
  $("#tsel").addEventListener("change", e => app.select(e.target.value ? Number(e.target.value) : null));
  $("#go").addEventListener("click", () => { audio.unlock(); app.toggle(); });
  $("#reset").addEventListener("click", () => app.reset());
  $("#skip").addEventListener("click", () => app.skip());

  function render() {
    const s = app.read(), v = app.timerView();
    document.body.dataset.cat = v.cat;
    for (const b of $$("#cats .cat")) {
      const on = b.dataset.c === v.cat;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
      b.disabled = v.running;
    }
    const open = s.tasks.filter(t => !t.done);
    const key = JSON.stringify([open.map(t => [t.id, t.text, t.cat]), s.ui.activeTaskId]);
    if (key !== optionsKey) {
      optionsKey = key;
      $("#tsel").innerHTML = `<option value="">No task selected</option>` + open.map(t => `<option value="${t.id}"${t.id === s.ui.activeTaskId ? " selected" : ""}>${esc(t.text)} · ${CAT_SHORT[t.cat]}</option>`).join("");
    }
    $("#tsel").disabled = v.running;
    $("#go").textContent = v.running ? "Pause" : !v.fresh ? "Resume" : v.phase === "focus" ? (v.cat === "med" ? "Start session" : "Start focus") : "Start break";
    const t = v.active;
    $("#now").innerHTML = t
      ? `Working on <b>${esc(t.text)}</b><span class="nm">${t.sessions}${t.estimate ? ` of ${t.estimate}` : ""} session${t.sessions === 1 && !t.estimate ? "" : "s"} · ${fmtMin(t.minutes)}</span>`
      : "Pick a task, or just start the timer.";
    const days = stats.byDay(s.sessions), min = days.get(s.today)?.minutes ?? 0, g = progress(min, s.settings.goal), st = stats.streaks(days, s.today);
    $("#goal").innerHTML = `<svg class="gring" viewBox="0 0 36 36" role="img" aria-label="${g.pct}% of daily goal"><circle class="gt" cx="18" cy="18" r="15"/><circle class="gp" cx="18" cy="18" r="15" stroke-dasharray="${((g.pct / 100) * GCIRC).toFixed(2)} ${GCIRC.toFixed(2)}" transform="rotate(-90 18 18)"/></svg><div><b>${min}</b> / ${s.settings.goal} min today${g.reached ? " ✓" : ""}<br><span>${ic("flame")} ${st.current}-day streak</span></div>`;
    paint();
  }

  /** Runs every tick: touches only the dial. */
  function paint() {
    const v = app.timerView();
    $("#time").textContent = clock(v.left);
    $("#phase").textContent = v.label;
    $("#ring").style.strokeDashoffset = String(CIRC * (1 - v.left / v.total));
    $("#hint").textContent = v.running ? (v.phase === "focus" ? "Locked in" : "Rest your eyes") : !v.fresh ? "Paused" : "";
    $("#dial").classList.toggle("breathe", v.running && (v.phase === "break" || v.cat === "med"));
    document.title = v.running ? `${clock(v.left)} · ${v.label}` : "Lock in";
  }
  return { render, paint, focusMode };
}
