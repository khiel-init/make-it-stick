// Single source of truth for what the service worker caches.
// `npm run precache` rewrites the generated block in sw.js; tests/sw.test.js fails if it is stale.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const INCLUDE = [/^index\.html$/, /^manifest\.webmanifest$/, /^icons\/[^/]+\.png$/, /^css\/[^/]+\.css$/, /^fonts\/[^/]+\.woff2$/, /^js\/.+\.js$/];
const START = "// BEGIN GENERATED (npm run precache)", END = "// END GENERATED";

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? (["node_modules", ".git"].includes(name) ? [] : walk(p)) : [p];
  });
}
export function buildPrecache(root = ROOT) {
  const files = walk(root).map(p => relative(root, p).split(sep).join("/")).filter(f => INCLUDE.some(r => r.test(f))).sort();
  const hash = createHash("sha256");
  for (const f of files) hash.update(f).update(readFileSync(join(root, f)));
  return { version: hash.digest("hex").slice(0, 10), files: ["./", ...files] };
}
export const block = ({ version, files }) => `${START}\nconst VERSION = "${version}";\nconst FILES = ${JSON.stringify(files, null, 2)};\n${END}`;
export function currentBlock(swText) {
  const a = swText.indexOf(START), b = swText.indexOf(END);
  return a === -1 || b === -1 ? null : swText.slice(a, b + END.length);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const swPath = join(ROOT, "sw.js"), text = readFileSync(swPath, "utf8"), old = currentBlock(text), next = block(buildPrecache());
  writeFileSync(swPath, old ? text.replace(old, next) : text);
  console.log(old === next ? "sw.js already up to date" : `sw.js updated (${buildPrecache().files.length} files)`);
}
