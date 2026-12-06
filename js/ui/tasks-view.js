import { $, $$, esc } from "./dom.js";
import { ic } from "./icons.js";
import { CATS, CAT_SHORT } from "../core/cats.js";
import { fmtMin } from "../core/time.js";
import { sections } from "../domain/tasks.js";
import { confirmDialog } from "./dialog.js";

export function mountTasks({ app }) {
  let filter = "all", lastCat = null, editing = null;
  $("#tcat").innerHTML = CATS.map(c => `<option value="${c}">${CAT_SHORT[c]}</option>`).join("");
  $("#te-cat").innerHTML = $("#tcat").innerHTML;

  $("#add").addEventListener("submit", e => {
    e.preventDefault();
    const text = $("#txt").value.trim();
    if (!text) return;
    app.addTask({ text, cat: $("#tcat").value, priority: $("#tpri").value });
    $("#txt").value = "";
    $("#txt").focus();
  });
  $("#fl").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { filter = b.dataset.f; render(); } });
  $("#list").addEventListener("click", e => {
    const btn = e.target.closest("[data-a]");
    if (!btn) return;
    const id = Number(btn.closest("[data-id]")?.dataset.id);
    const act = btn.dataset.a;
    if (act === "done") app.toggleDone(id);
    else if (act === "work") app.workOn(id);
    else if (act === "edit") openEdit(id);
    else if (act === "del") app.removeTask(id);
    else if (act === "clear") confirmDialog({ title: "Clear completed tasks?", body: "Done tasks are removed from the list. Your session history stays.", confirm: "Clear", danger: true }).then(ok => ok && app.clearDone());
  });

  function row(t, today, activeId) {
    const late = t.due && t.due < today && !t.done;
    const prog = t.estimate ? `${t.sessions}/${t.estimate}` : t.sessions ? `${t.sessions}×` : "";
    return `<li class="t${t.done ? " done" : ""}${t.id === activeId ? " act" : ""}" data-id="${t.id}" style="--c:var(--${t.cat})">
<button class="chk" type="button" data-a="done" aria-label="${t.done ? "Mark not done" : "Mark done"}: ${esc(t.text)}"><span class="bx">${t.done ? ic("check") : ""}</span></button>
<div class="tx"><span class="tt">${esc(t.text)}</span><span class="meta">${t.priority === "high" ? '<span class="badge">High</span>' : ""}<span>${CAT_SHORT[t.cat]}</span>${prog ? `<span>${prog} · ${fmtMin(t.minutes)}</span>` : ""}${t.due ? `<span class="${late ? "late" : ""}">${late ? "overdue" : "due"} ${esc(t.due)}</span>` : ""}</span></div>
${t.done ? "" : `<button class="ib" type="button" data-a="work" aria-label="Work on ${esc(t.text)}" title="Work on this">${ic("play")}</button>`}
<button class="ib" type="button" data-a="edit" aria-label="Edit ${esc(t.text)}" title="Edit">${ic("edit")}</button>
<button class="ib danger" type="button" data-a="del" aria-label="Delete ${esc(t.text)}" title="Delete">${ic("trash")}</button></li>`;
  }

  function render() {
    const s = app.read();
    if (s.timer.cat !== lastCat) { lastCat = s.timer.cat; $("#tcat").value = lastCat; }
    const counts = { all: s.tasks.filter(t => !t.done).length };
    for (const c of CATS) counts[c] = s.tasks.filter(t => !t.done && t.cat === c).length;
    $("#fl").innerHTML = ["all", ...CATS].map(c => `<button type="button" data-f="${c}" aria-pressed="${filter === c}">${c === "all" ? "All" : CAT_SHORT[c]} ${counts[c]}</button>`).join("");
    const sec = sections(s.tasks, s.today, filter);
    const html = [["Today", sec.today], ["Backlog", sec.backlog], ["Done", sec.done]].filter(([, l]) => l.length).map(([name, l]) =>
      `<section class="sec" aria-label="${name}"><h3>${name} <span>${l.length}${name === "Done" ? ` · <button class="lnk" type="button" data-a="clear">Clear</button>` : ""}</span></h3><ul>${l.map(t => row(t, s.today, s.ui.activeTaskId)).join("")}</ul></section>`).join("");
    $("#list").innerHTML = html || `<p class="empty">${s.tasks.length ? "Nothing here for this filter." : "No tasks yet. Add one above, then press play to lock in."}</p>`;
  }

  /* ---- edit dialog ---- */
  function openEdit(id) {
    const t = app.read().tasks.find(x => x.id === id);
    if (!t) return;
    editing = id;
    $("#te-text").value = t.text; $("#te-cat").value = t.cat; $("#te-pri").value = t.priority;
    $("#te-due").value = t.due ?? ""; $("#te-est").value = t.estimate || ""; $("#te-notes").value = t.notes;
    $("#tdlg").showModal();
    $("#te-text").focus();
  }
  const visibleIds = id => { const s = app.read(), sec = sections(s.tasks, s.today, filter); return [sec.today, sec.backlog, sec.done].find(l => l.some(t => t.id === id))?.map(t => t.id) ?? []; };
  $("#tform").addEventListener("submit", e => {
    e.preventDefault();
    app.updateTask(editing, { text: $("#te-text").value, cat: $("#te-cat").value, priority: $("#te-pri").value, due: $("#te-due").value || null, estimate: $("#te-est").value, notes: $("#te-notes").value });
    $("#tdlg").close();
  });
  $("#te-up").addEventListener("click", () => app.moveTask(editing, -1, visibleIds(editing)));
  $("#te-down").addEventListener("click", () => app.moveTask(editing, 1, visibleIds(editing)));
  $("#te-del").addEventListener("click", () => { $("#tdlg").close(); app.removeTask(editing); });
  $("#tdx").addEventListener("click", () => $("#tdlg").close());

  return { render, openEdit, focusAdd: () => $("#txt").focus() };
}
