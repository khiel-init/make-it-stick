import { $ } from "./dom.js";
export function createToast(root = $("#toast")) {
  const msg = $("#toastMsg", root), act = $("#toastAct", root);
  let timer = 0, run = null;
  const hide = () => { clearTimeout(timer); root.classList.remove("show"); act.hidden = true; run = null; };
  act.addEventListener("click", () => { const f = run; hide(); f?.(); });
  return (message, { action, ms = 3500 } = {}) => {
    msg.textContent = message;
    act.hidden = !action;
    act.textContent = action?.label ?? "";
    run = action?.run ?? null;
    root.classList.add("show");
    clearTimeout(timer);
    timer = setTimeout(hide, action ? Math.max(ms, 7000) : ms);
  };
}
