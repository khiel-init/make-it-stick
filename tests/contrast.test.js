// WCAG AA on the design tokens in both themes, so a colour tweak cannot silently break readability.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../css/tokens.css", import.meta.url), "utf8");
const vars = block => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\b/g)].map(m => [m[1], m[2]]));
const dark = vars(css.match(/^:root\{([^}]*)\}/m)[1]);
const light = vars(css.match(/:root\[data-theme="light"\]\{([^}]*)\}/)[1]);

const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const CATS = ["read", "ex", "proj", "med"];

for (const [name, t] of [["dark", dark], ["light", light]]) {
  test(`contrast (${name}): text and muted text are readable on every surface`, () => {
    for (const fg of ["text", "muted"]) for (const bg of ["bg", "surface", "surface2"]) assert.ok(ratio(t[fg], t[bg]) >= 4.5, `${fg} on ${bg}: ${ratio(t[fg], t[bg]).toFixed(2)}`);
  });
  test(`contrast (${name}): category colours and brand work as text on bg and surface`, () => {
    for (const fg of [...CATS, "brand", "danger"]) for (const bg of ["bg", "surface"]) assert.ok(ratio(t[fg], t[bg]) >= 4.5, `${fg} on ${bg}: ${ratio(t[fg], t[bg]).toFixed(2)}`);
  });
  test(`contrast (${name}): button text on category and brand fills`, () => {
    for (const bg of [...CATS, "brand"]) assert.ok(ratio(t.on, t[bg]) >= 4.5, `on ${bg}: ${ratio(t.on, t[bg]).toFixed(2)}`);
  });
}
