import { afterAll, expect, test } from "bun:test";
import i18n from "@/i18n";
import "@/components/legal/LegalPage"; // Brings the English legal words.
import en from "./locales/en";
import { SUPPORTED_LANGUAGE_CODES } from "./supported-languages";

afterAll(() => i18n.changeLanguage("en"));

const t = (key: string) => i18n.t(key, { ns: "common" });

test("English is ready at once; another language's words arrive with the change", async () => {
  await i18n.changeLanguage("en");
  expect(t("actions.save")).toBe("Save");
  // Test files share one i18n, and an earlier one may have opened the app in French.
  delete i18n.store.data.fr;
  await i18n.changeLanguage("fr");
  expect(t("actions.save")).toBe("Enregistrer");
});

test("a regional code uses its language", async () => {
  await i18n.changeLanguage("pt-BR");
  expect(t("actions.save")).toBe("Salvar");
});

test("the page says which language it is in, for screen readers", async () => {
  for (const language of ["pt", "en"]) {
    await i18n.changeLanguage(language);
    expect(document.documentElement.lang).toBe(language);
  }
});

test.each(SUPPORTED_LANGUAGE_CODES)("%s brings every namespace", async (language) => {
  await i18n.changeLanguage(language);
  for (const namespace of Object.keys(en)) {
    expect(Object.keys(i18n.getResourceBundle(language, namespace) ?? {}).length).toBeGreaterThan(0);
  }
});

/** "a.b_one" → its text, for every text in a namespace. */
const texts = (tree: object, path = ""): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]) => (typeof value === "object" ? texts(value, `${path}${key}.`) : [[path + key, String(value)] as [string, string]]));
/** Languages count differently (one, few, many), so plural forms are compared as one text. */
const single = (key: string) => key.replace(/_(zero|one|two|few|many|other)$/, "");
const blanks = (text: string) => [...text.matchAll(/\{\{\s*(\w+)/g)].map((m) => m[1]!).sort();

test.each(SUPPORTED_LANGUAGE_CODES)("%s has every text, with the same blanks to fill in", async (language) => {
  await i18n.changeLanguage(language);
  const problems: string[] = [];
  for (const [namespace, tree] of Object.entries(en)) {
    const english = new Map(texts(tree));
    const own = new Map(texts(i18n.getResourceBundle(language, namespace)));
    const [wanted, had] = [new Set([...english.keys()].map(single)), new Set([...own.keys()].map(single))];
    for (const key of wanted) if (!had.has(key)) problems.push(`${namespace}: ${key} is missing`);
    for (const key of had) if (!wanted.has(key)) problems.push(`${namespace}: ${key} is not in English`);
    for (const [key, text] of own) {
      const model = english.get(key) ?? english.get(`${single(key)}_other`);
      if (!text.trim()) problems.push(`${namespace}: ${key} is empty`);
      else if (model !== undefined && String(blanks(text)) !== String(blanks(model))) problems.push(`${namespace}: ${key} fills in {${blanks(text)}}, not {${blanks(model)}}`);
    }
  }
  expect(problems).toEqual([]);
});
