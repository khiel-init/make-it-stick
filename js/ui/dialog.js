import { $, $$ } from "./dom.js";
/** Click on the backdrop closes a dialog. */
export const wireBackdrop = () => $$("dialog").forEach(d => d.addEventListener("click", e => { if (e.target === d) d.close(); }));
export function confirmDialog({ title, body, confirm = "Confirm", danger = false }) {
  return new Promise(resolve => {
    const d = $("#cdlg"), ok = $("#cok");
    $("#ctitle").textContent = title;
    $("#cbody").textContent = body;
    ok.textContent = confirm;
    ok.classList.toggle("danger", danger);
    const done = v => { resolve(v); if (d.open) d.close(); };
    d.addEventListener("close", () => resolve(false), { once: true });
    ok.onclick = () => done(true);
    $("#ccancel").onclick = () => done(false);
    d.showModal();
  });
}
