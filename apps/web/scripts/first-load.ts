import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

/**
 * Fails when the first load grows past the budget: what a phone must download before the app can draw anything.
 * That is index.html, the scripts and styles it names, every file those scripts import up front, and the
 * preloaded font. Pages opened later are `lazyPage`s in src/router.tsx and do not count.
 *
 *   bun run build && bun run size
 *
 * When it fails, look for a page or library that became part of the first load. Raise the number only on purpose.
 */
const BUDGET_KB = 240;

const dist = new URL("../dist/", import.meta.url);
const read = (file: string) => readFileSync(new URL(file, dist));
const html = read("index.html").toString();

const files = new Set(["index.html"]);
function add(file: string): void {
  if (files.has(file)) return;
  files.add(file);
  if (!file.endsWith(".js")) return;
  // `import … from "./x.js"` and `import "./x.js"`; a page opened later is `import("./x.js")`.
  for (const [, name] of read(file).toString().matchAll(/(?:\bfrom|\bimport)\s*["']\.\/([\w.-]+\.js)["']/g)) add(`assets/${name}`);
}
for (const [, file] of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="\/(assets\/[^"]+)"/g)) add(file!);

const sizes = [...files].map((file) => {
  const bytes = read(file);
  return { file, kb: (file.endsWith(".woff2") ? bytes : gzipSync(bytes, { level: 9 })).length / 1000 };
});
const scripts = sizes.filter(({ file }) => file.endsWith(".js"));
if (scripts.length === 0) throw new Error("index.html names no script: this check no longer reads the build correctly.");

for (const { file, kb } of sizes.sort((a, b) => b.kb - a.kb)) console.log(`${kb.toFixed(1).padStart(7)} KB  ${file}`);
const total = sizes.reduce((sum, { kb }) => sum + kb, 0);
console.log(`${total.toFixed(1).padStart(7)} KB  first load, compressed (budget ${BUDGET_KB} KB)`);
if (total > BUDGET_KB) {
  console.error(`The first load is ${(total - BUDGET_KB).toFixed(1)} KB over its budget.`);
  process.exit(1);
}
