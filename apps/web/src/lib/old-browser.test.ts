import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8");

/** One word of newer syntax stops the whole script, on exactly the browsers it is for. */
test("the message for old browsers is written in syntax they can read", () => {
  const script = html.match(/<script>([^]*?versado:old-browser[^]*?)<\/script>/)?.[1]?.split("<script>").at(-1);
  expect(script).toContain("Continue anyway");
  // Compiling for an old browser changes nothing when nothing is new.
  const compiled = (target: ts.ScriptTarget) => ts.transpile(script!, { target, alwaysStrict: false });
  expect(compiled(ts.ScriptTarget.ES5)).toBe(compiled(ts.ScriptTarget.ESNext));
});
