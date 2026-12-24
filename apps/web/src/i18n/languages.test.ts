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

test.each(SUPPORTED_LANGUAGE_CODES)("%s brings every namespace", async (language) => {
  await i18n.changeLanguage(language);
  for (const namespace of Object.keys(en)) {
    expect(Object.keys(i18n.getResourceBundle(language, namespace) ?? {}).length).toBeGreaterThan(0);
  }
});
