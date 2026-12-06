import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { buildPrecache, block, currentBlock } from "../scripts/precache.mjs";

const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");

test("sw.js precache list is up to date (run `npm run precache` if this fails)", () => {
  assert.equal(currentBlock(sw), block(buildPrecache()));
});
test("everything index.html, the manifest and the CSS reference is precached", () => {
  const { files } = buildPrecache(), set = new Set(files);
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  for (const m of html.matchAll(/(?:href|src)="((?:css|js|icons)\/[^"]+)"/g)) assert.ok(set.has(m[1]), `${m[1]} missing from precache`);
  for (const m of readFileSync(new URL("../css/base.css", import.meta.url), "utf8").matchAll(/url\(\.\.\/(fonts\/[^)]+)\)/g)) assert.ok(set.has(m[1]), `${m[1]} missing`);
  const manifest = JSON.parse(readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
  for (const i of manifest.icons) assert.ok(set.has(i.src) && existsSync(new URL(`../${i.src}`, import.meta.url)), i.src);
  assert.ok(set.has("icons/apple-touch-icon.png"));
});
