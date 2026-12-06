import { $, esc } from "./dom.js";
import { CATS, CAT_SHORT } from "../core/cats.js";
import { addDays, fmtMin } from "../core/time.js";
import * as stats from "../domain/stats.js";
import { progress } from "../domain/goals.js";

export function mountInsights({ app }) {
  let range = 7;
  $("#ins").addEventListener("click", e => { const b = e.target.closest("[data-r]"); if (b) { range = Number(b.dataset.r); render(); } });

  function render() {
    const s = app.read(), days = stats.byDay(s.sessions), today = s.today;
    if (!s.sessions.length) { $("#ins").innerHTML = `<p class="empty">Finish a focus session and your streaks, weekly totals and heatmap appear here.</p>`; return; }
    const from = addDays(today, -(range - 1)), sum = stats.summary(days, from, today);
    const td = days.get(today), st = stats.streaks(days, today), g = progress(td?.minutes ?? 0, s.settings.goal), best = stats.bestDay(days);
    const bars = stats.lastDays(days, today, range === 1 ? 7 : range), max = Math.max(1, ...bars.map(b => b.minutes));
    const heat = stats.heatmap(days, today, 12);
    const top = stats.topTasks(s.sessions, from, today, 5), catMax = Math.max(1, ...CATS.map(c => sum.byCat[c] ?? 0));
    $("#ins").innerHTML = `
<div class="stats">
<div class="stat"><strong>${td?.minutes ?? 0}</strong><span>min today · ${g.pct}% of goal</span></div>
<div class="stat"><strong>${st.current}</strong><span>day streak · best ${st.best}</span></div>
<div class="stat"><strong>${fmtMin(sum.minutes)}</strong><span>${range === 1 ? "today" : `last ${range} days`} · ${sum.n} sessions</span></div>
</div>
<div class="seg" role="group" aria-label="Range">${[[1, "Today"], [7, "7 days"], [30, "30 days"]].map(([r, l]) => `<button type="button" data-r="${r}" aria-pressed="${range === r}">${l}</button>`).join("")}</div>
<div class="wk" role="img" aria-label="Focus minutes per day: ${bars.map(b => `${b.day} ${b.minutes}`).join(", ")}">${bars.map(b => b.minutes ? `<i style="--h:${Math.max(6, Math.round((b.minutes / max) * 100))}%" title="${b.day}: ${b.minutes} min"></i>` : `<i data-z title="${b.day}: 0 min"></i>`).join("")}</div>
<div class="cap"><span>${bars[0].day}</span><span>${best ? `best day ${best.minutes} min` : ""}</span><span>${today}</span></div>
<h3>Last 12 weeks</h3>
<div class="heat" role="img" aria-label="Focus heatmap of the last 12 weeks">${heat.map(c => c ? `<i data-l="${c.level}" title="${c.day}: ${c.minutes} min"></i>` : `<i data-x></i>`).join("")}</div>
<h3>By category</h3>
${CATS.map(c => `<div class="bar" style="--c:var(--${c})"><span>${CAT_SHORT[c]}</span><div><i style="--w:${Math.round(((sum.byCat[c] ?? 0) / catMax) * 100)}%"></i></div><em>${sum.byCat[c] ?? 0}</em></div>`).join("")}
${top.length ? `<h3>Top tasks</h3>${top.map(t => `<div class="bar" style="--c:var(--${t.cat})"><span title="${esc(t.name)}">${esc(t.name || "Untitled")}</span><div><i style="--w:${Math.round((t.minutes / top[0].minutes) * 100)}%"></i></div><em>${t.minutes}</em></div>`).join("")}` : ""}`;
  }
  return { render };
}
