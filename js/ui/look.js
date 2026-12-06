import { CATS } from "../core/cats.js";
import { $ } from "./dom.js";
/** Applies appearance settings to the document. */
export function applyLook(s) {
  const root = document.documentElement;
  if (s.theme === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", s.theme);
  root.style.zoom = s.scale === 1 ? "" : String(s.scale);
  root.style.setProperty("--bgo", String(s.bg / 100));
  for (const c of CATS) { if (s.colors[c]) root.style.setProperty(`--${c}`, s.colors[c]); else root.style.removeProperty(`--${c}`); }
  document.body.classList.toggle("ns", !s.shapes);
  document.body.classList.toggle("ng", !s.grain);
  document.body.classList.toggle("nm", !s.motion);
  const bg = getComputedStyle(document.body).getPropertyValue("--bg").trim();
  $("#tc")?.setAttribute("content", bg || "#0A0A0F");
}
