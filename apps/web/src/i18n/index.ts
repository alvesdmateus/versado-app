import i18n, { type BackendModule, type ResourceLanguage } from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { loadChunk } from "@/lib/load-chunk";
import en from "./locales/en";

/** Each language is its own file, so a learner downloads theirs and English, which fills any gap. */
const languages: Record<string, () => Promise<ResourceLanguage>> = {
  pt: () => import("./locales/pt").then((m) => m.default),
  es: () => import("./locales/es").then((m) => m.default),
  fr: () => import("./locales/fr").then((m) => m.default),
  de: () => import("./locales/de").then((m) => m.default),
};

const loading = new Map<string, Promise<ResourceLanguage>>();

/** i18next asks once per namespace; a language is downloaded once, and again only after a failure. */
function loadLanguage(code: string): Promise<ResourceLanguage> {
  const load = languages[code];
  if (!load) return Promise.resolve({}); // A regional code such as pt-BR: the words are in `pt`.
  let words = loading.get(code);
  if (!words) {
    words = loadChunk(load);
    loading.set(code, words);
    words.catch(() => loading.delete(code));
  }
  return words;
}

const languageFiles: BackendModule = {
  type: "backend",
  init() {},
  read(language, namespace, done) {
    loadLanguage(language).then(
      (words) => done(null, words[namespace] ?? {}),
      (error) => done(error, false)
    );
  },
};

// The page says which language it is in: a screen reader picks its voice by it, and the browser where to split words.
i18n.on("languageChanged", () => {
  if (i18n.resolvedLanguage) document.documentElement.lang = i18n.resolvedLanguage;
});

i18n
  .use(languageFiles)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { en },
    partialBundledLanguages: true,
    fallbackLng: "en",
    defaultNS: "common",
    ns: Object.keys(en),
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
      lookupLocalStorage: "i18nextLng",
    },
  });

export default i18n;
