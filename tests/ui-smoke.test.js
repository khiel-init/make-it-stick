// Boots the real index.html + js/main.js in jsdom and drives it like a user. Catches wiring mistakes
// (missing ids, bad imports, event handlers) that unit tests cannot see.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let JSDOM;
try { ({ JSDOM } = await import("jsdom")); } catch { /* optional dev dependency */ }

const MIN = 60000;
test("UI smoke: full user journey through the real DOM", { skip: !JSDOM && "jsdom not installed" }, async () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const dom = new JSDOM(html, { url: "http://localhost/", pretendToBeVisual: true });
  const { window } = dom, { document } = window;
  let clockNow = new Date(2026, 11, 6, 9, 0).getTime();
  const realNow = Date.now;
  Date.now = () => clockNow;
  let tick = () => {};
  const errors = [];
  const realError = console.error;
  console.error = (...a) => errors.push(a.join(" "));
  const realInterval = globalThis.setInterval;
  globalThis.setInterval = (fn, ...rest) => { if (String(fn).includes("app.tick")) tick = fn; else realInterval(fn, ...rest).unref?.(); return 0; };

  for (const d of document.querySelectorAll("dialog")) {
    d.showModal = () => d.setAttribute("open", "");
    d.close = () => { if (d.hasAttribute("open")) { d.removeAttribute("open"); d.dispatchEvent(new window.Event("close")); } };
  }
  const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  Object.entries({ window, document, localStorage: window.localStorage, location: window.location, getComputedStyle: window.getComputedStyle.bind(window),
    matchMedia: () => ({ matches: false }), addEventListener: window.addEventListener.bind(window), removeEventListener: window.removeEventListener.bind(window) }).forEach(([k, v]) => def(k, v));
  def("navigator", { userAgent: "test", vibrate() {}, storage: undefined });

  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const flush = () => new Promise(r => setTimeout(r, 0));
  const click = el => el.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  const submit = form => form.dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }));

  try {
    await import("../js/main.js");
    await flush();
    assert.equal($("#go").textContent, "Start focus");
    assert.equal($("#time").textContent, "25:00");
    assert.equal($$("#cats .cat").length, 4);
    assert.equal($$("svg.i").length > 8, true, "icons mounted");
    assert.match($("#ins").textContent, /Finish a focus session/);

    $("#txt").value = "Read closures <img src=x onerror=alert(1)>";
    $("#tpri").value = "high";
    submit($("#add"));
    await flush();
    assert.equal($$("#list .t").length, 1);
    assert.equal($$("#list img").length, 0, "task text is escaped");
    assert.match($("#list").textContent, /High/);
    assert.equal($$("#tsel option").length, 2);

    click($("#list [data-a=work]"));
    await flush();
    assert.match($("#now").textContent, /Working on/);
    click($("#go"));
    await flush();
    assert.equal($("#go").textContent, "Pause");
    clockNow += 25 * MIN;
    tick();
    await flush();
    assert.match($("#goal").textContent, /25 \/ 100 min today/);
    assert.match($("#ins").textContent, /25/);
    assert.equal($$(".heat i").length, 84);
    assert.equal($("#toast").classList.contains("show"), true);
    assert.equal($("#phase").textContent, "Break");
    assert.match($("#list").textContent, /1× · 25m/);

    click($("#setBtn"));
    assert.equal($("#dlg").hasAttribute("open"), true);
    for (const word of ["Appearance", "Timer", "Goals", "Alerts", "Obsidian", "Data", "Shortcuts"]) assert.match($("#db").textContent, new RegExp(word));
    click($('.seg button[data-k=theme][data-v=light]'));
    await flush();
    assert.equal(document.documentElement.getAttribute("data-theme"), "light");
    const goal = $("#n-goal");
    goal.value = "50"; goal.dispatchEvent(new window.Event("change", { bubbles: true }));
    await flush();
    assert.match($("#goal").textContent, /\/ 50 min/);
    click($('[data-x="export"]'));
    $("#dlg").close();

    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }));
    assert.equal($("#pdlg").hasAttribute("open"), true);
    $("#pq").value = "focus mode";
    $("#pq").dispatchEvent(new window.Event("input"));
    $("#pq").dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    assert.equal(document.body.classList.contains("focus"), true);
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    assert.equal(document.body.classList.contains("focus"), false);

    click($("#list [data-a=edit]"));
    assert.equal($("#tdlg").hasAttribute("open"), true);
    assert.match($("#te-text").value, /Read closures/);
    $("#te-text").value = "Renamed task";
    $("#te-due").value = "2026-12-01";
    $("#te-est").value = "3";
    submit($("#tform"));
    await flush();
    assert.match($("#list").textContent, /Renamed task/);
    assert.match($("#list").textContent, /overdue 2026-12-01/);
    assert.match($("#now").textContent, /of 3 sessions/);

    click($("#list [data-a=del]"));
    await flush();
    assert.equal($$("#list .t").length, 0);
    assert.equal($("#toastAct").hidden, false);
    click($("#toastAct"));
    await flush();
    assert.equal($$("#list .t").length, 1, "undo restores the task");

    assert.deepEqual(errors.filter(e => !/Not implemented: navigation/.test(e)), [], "no errors were logged (jsdom cannot follow the export download link)");
  } finally {
    Date.now = realNow; console.error = realError; globalThis.setInterval = realInterval;
  }
});
