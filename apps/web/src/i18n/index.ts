import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";

import enCommon from "./locales/en/common.json";
import enAuth from "./locales/en/auth.json";
import enOnboarding from "./locales/en/onboarding.json";
import enProfile from "./locales/en/profile.json";
import enDecks from "./locales/en/decks.json";
import enStudy from "./locales/en/study.json";
import enHome from "./locales/en/home.json";
import enCommunity from "./locales/en/community.json";
import enBilling from "./locales/en/billing.json";
import enErrors from "./locales/en/errors.json";
import enLearn from "./locales/en/learn.json";
import enFlashcards from "./locales/en/flashcards.json";
import enLegal from "./locales/en/legal.json";
import enLanding from "./locales/en/landing.json";
import ptCommon from "./locales/pt/common.json";
import ptAuth from "./locales/pt/auth.json";
import ptOnboarding from "./locales/pt/onboarding.json";
import ptProfile from "./locales/pt/profile.json";
import ptDecks from "./locales/pt/decks.json";
import ptStudy from "./locales/pt/study.json";
import ptHome from "./locales/pt/home.json";
import ptCommunity from "./locales/pt/community.json";
import ptBilling from "./locales/pt/billing.json";
import ptErrors from "./locales/pt/errors.json";
import ptLearn from "./locales/pt/learn.json";
import ptFlashcards from "./locales/pt/flashcards.json";
import ptLegal from "./locales/pt/legal.json";
import ptLanding from "./locales/pt/landing.json";
import esCommon from "./locales/es/common.json";
import esAuth from "./locales/es/auth.json";
import esOnboarding from "./locales/es/onboarding.json";
import esProfile from "./locales/es/profile.json";
import esDecks from "./locales/es/decks.json";
import esStudy from "./locales/es/study.json";
import esHome from "./locales/es/home.json";
import esCommunity from "./locales/es/community.json";
import esBilling from "./locales/es/billing.json";
import esErrors from "./locales/es/errors.json";
import esLearn from "./locales/es/learn.json";
import esFlashcards from "./locales/es/flashcards.json";
import esLegal from "./locales/es/legal.json";
import esLanding from "./locales/es/landing.json";
import frCommon from "./locales/fr/common.json";
import frAuth from "./locales/fr/auth.json";
import frOnboarding from "./locales/fr/onboarding.json";
import frProfile from "./locales/fr/profile.json";
import frDecks from "./locales/fr/decks.json";
import frStudy from "./locales/fr/study.json";
import frHome from "./locales/fr/home.json";
import frCommunity from "./locales/fr/community.json";
import frBilling from "./locales/fr/billing.json";
import frErrors from "./locales/fr/errors.json";
import frLearn from "./locales/fr/learn.json";
import frFlashcards from "./locales/fr/flashcards.json";
import frLegal from "./locales/fr/legal.json";
import frLanding from "./locales/fr/landing.json";
import deCommon from "./locales/de/common.json";
import deAuth from "./locales/de/auth.json";
import deOnboarding from "./locales/de/onboarding.json";
import deProfile from "./locales/de/profile.json";
import deDecks from "./locales/de/decks.json";
import deStudy from "./locales/de/study.json";
import deHome from "./locales/de/home.json";
import deCommunity from "./locales/de/community.json";
import deBilling from "./locales/de/billing.json";
import deErrors from "./locales/de/errors.json";
import deLearn from "./locales/de/learn.json";
import deFlashcards from "./locales/de/flashcards.json";
import deLegal from "./locales/de/legal.json";
import deLanding from "./locales/de/landing.json";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      en: { common: enCommon, auth: enAuth, onboarding: enOnboarding, profile: enProfile, decks: enDecks, study: enStudy, home: enHome, community: enCommunity, billing: enBilling, errors: enErrors, learn: enLearn, flashcards: enFlashcards, legal: enLegal, landing: enLanding },
      pt: { common: ptCommon, auth: ptAuth, onboarding: ptOnboarding, profile: ptProfile, decks: ptDecks, study: ptStudy, home: ptHome, community: ptCommunity, billing: ptBilling, errors: ptErrors, learn: ptLearn, flashcards: ptFlashcards, legal: ptLegal, landing: ptLanding },
      es: { common: esCommon, auth: esAuth, onboarding: esOnboarding, profile: esProfile, decks: esDecks, study: esStudy, home: esHome, community: esCommunity, billing: esBilling, errors: esErrors, learn: esLearn, flashcards: esFlashcards, legal: esLegal, landing: esLanding },
      fr: { common: frCommon, auth: frAuth, onboarding: frOnboarding, profile: frProfile, decks: frDecks, study: frStudy, home: frHome, community: frCommunity, billing: frBilling, errors: frErrors, learn: frLearn, flashcards: frFlashcards, legal: frLegal, landing: frLanding },
      de: { common: deCommon, auth: deAuth, onboarding: deOnboarding, profile: deProfile, decks: deDecks, study: deStudy, home: deHome, community: deCommunity, billing: deBilling, errors: deErrors, learn: deLearn, flashcards: deFlashcards, legal: deLegal, landing: deLanding },
    },
    fallbackLng: "en",
    defaultNS: "common",
    ns: ["common", "auth", "onboarding", "profile", "decks", "study", "home", "community", "billing", "errors", "learn", "flashcards", "legal", "landing"],
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      caches: ["localStorage"],
      lookupLocalStorage: "i18nextLng",
    },
  });

export default i18n;
