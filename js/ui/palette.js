import { $, esc } from "./dom.js";

export function mountPalette({ getCommands }) {
  const dlg = $("#pdlg"), q = $("#pq"), list = $("#pl");
  let shown = [], idx = 0;
  function draw() {
    const term = q.value.trim().toLowerCase();
    shown = getCommands().filter(c => c.label.toLowerCase().includes(term));
    idx = Math.max(0, Math.min(idx, shown.length - 1));
    list.innerHTML = shown.length ? shown.map((c, i) => `<li role="option" id="pc${i}" data-i="${i}" aria-selected="${i === idx}"><span>${esc(c.label)}</span><small>${esc(c.hint ?? "")}</small></li>`).join("") : `<li role="option" aria-selected="false"><span>No matching command</span></li>`;
    q.setAttribute("aria-activedescendant", shown.length ? `pc${idx}` : "");
    list.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }
  const run = i => { const c = shown[i]; if (!c) return; dlg.close(); c.run(); };
  q.addEventListener("input", () => { idx = 0; draw(); });
  q.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { e.preventDefault(); idx = Math.min(idx + 1, shown.length - 1); draw(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); idx = Math.max(idx - 1, 0); draw(); }
    else if (e.key === "Enter") { e.preventDefault(); run(idx); }
  });
  list.addEventListener("click", e => { const li = e.target.closest("[data-i]"); if (li) run(Number(li.dataset.i)); });
  return { open() { q.value = ""; idx = 0; draw(); dlg.showModal(); q.focus(); } };
}
