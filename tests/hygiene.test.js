// Static checks that protect the architecture and the CSP: no inline code, imports resolve, every $("#id") exists.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = p => readFileSync(join(ROOT, p), "utf8");
const walk = d => readdirSync(join(ROOT, d)).flatMap(n => (statSync(join(ROOT, d, n)).isDirectory() ? walk(`${d}/${n}`) : [`${d}/${n}`]));
const jsFiles = walk("js").filter(f => f.endsWith(".js"));
const html = read("index.html");

test("index.html has no inline script, inline handler or remote resource (CSP-safe)", () => {
  assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, "inline <script>");
  assert.equal(/\son[a-z]+\s*=/i.test(html), false, "inline event handler");
  assert.equal(/(src|href)="https?:\/\//i.test(html), false, "remote resource");
  assert.match(html, /Content-Security-Policy/);
});

test("every relative import resolves to a real file", () => {
  for (const f of jsFiles) for (const m of read(f).matchAll(/from\s+"(\.[^"]+)"/g)) assert.ok(existsSync(resolve(ROOT, dirname(f), m[1])), `${f} imports ${m[1]}`);
});

test("every $(\"#id\") used by the UI exists in index.html", () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  for (const f of jsFiles.filter(x => x.startsWith("js/ui/") || x === "js/main.js")) {
    for (const m of read(f).matchAll(/\$\("#([\w-]+)"/g)) assert.ok(ids.has(m[1]), `${f} uses #${m[1]}`);
  }
});

test("layering: domain and core never touch the DOM or storage", () => {
  for (const f of jsFiles.filter(x => x.startsWith("js/domain/") || x === "js/core/schema.js" || x === "js/core/time.js")) {
    assert.equal(/\b(document|window|localStorage|indexedDB|navigator)\b/.test(read(f).replace(/\/\/.*$/gm, "")), false, `${f} touches the browser`);
  }
  for (const f of jsFiles.filter(x => x.startsWith("js/domain/"))) assert.equal(/from\s+"\.\.\/(ui|services|app)\//.test(read(f)), false, `${f} imports upward`);
});

test("no UI file writes to storage directly", () => {
  for (const f of jsFiles.filter(x => x.startsWith("js/ui/"))) assert.equal(/localStorage|setItem\(/.test(read(f)), false, f);
});

test("modules stay small (one responsibility per file)", () => {
  for (const f of jsFiles) assert.ok(read(f).split("\n").length <= 260, `${f} is over 260 lines`);
});
