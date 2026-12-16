import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { LegalList, LegalPage, LegalText, legalLink } from "@/components/legal/LegalPage";
import {
  CRASH_ANALYTICS,
  DEVELOPER_NAME,
  PRIVACY_EMAIL,
  PRIVACY_UPDATED,
  PROVIDER_POLICIES,
} from "@/lib/legal";

interface Item {
  id: string;
  term: string;
  text: string;
}

export interface PolicySection {
  id: string;
  title: string;
  paragraphs?: string[];
  items?: Item[];
  list?: string[];
  after?: string[];
}

export function PrivacyPolicyPage() {
  const { t, i18n } = useTranslation("legal");
  const { hash } = useLocation();

  const values = {
    developer: DEVELOPER_NAME,
    email: PRIVACY_EMAIL,
    provider: CRASH_ANALYTICS?.name ?? "",
  };
  const sections = t("privacy.sections", { returnObjects: true, ...values }) as PolicySection[];
  const crash: Item = {
    id: "crash",
    term: t("privacy.crash.term"),
    text: t(CRASH_ANALYTICS ? "privacy.crash.named" : "privacy.crash.none", values),
  };

  // The router does not scroll to a fragment on its own.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  function itemsOf(section: PolicySection): Item[] {
    const items = section.items ?? [];
    if (section.id === "data") return [...items, crash];
    if (section.id === "providers" && CRASH_ANALYTICS) {
      return [...items, { id: "crash", term: CRASH_ANALYTICS.name, text: crash.text }];
    }
    return items;
  }

  function policyUrl(id: string) {
    return id === "crash" ? CRASH_ANALYTICS?.url : PROVIDER_POLICIES[id];
  }

  return (
    <LegalPage title={t("privacy.title")}>
      <p className="mt-2 text-sm text-gb-mute">
        {t("privacy.updated", {
          date: new Intl.DateTimeFormat(i18n.language, { dateStyle: "long", timeZone: "UTC" }).format(
            new Date(PRIVACY_UPDATED)
          ),
        })}
      </p>
      <p className="mt-5 text-pretty">
        <LegalText>{t("privacy.intro", values)}</LegalText>
      </p>

      <nav aria-labelledby="contents" className="mt-6 border-y border-gb-seam py-4">
        <h2 id="contents" className="text-sm font-semibold text-gb-mute">
          {t("privacy.contents")}
        </h2>
        <ul className="mt-1 gap-x-8 sm:columns-2">
          {sections.map((s) => (
            <li key={s.id} className="break-inside-avoid">
              <a href={`#${s.id}`} className="block py-2.5 font-semibold underline-offset-4 hover:underline sm:py-1.5">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {sections.map((section) => (
        <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-4 pt-10">
          <h2 id={`${section.id}-title`} className="text-balance text-[22px] font-bold leading-snug tracking-[-0.025em]">
            {section.title}
          </h2>
          <Paragraphs texts={section.paragraphs} />
          {itemsOf(section).length > 0 && (
            <dl className="mt-3 divide-y divide-gb-seam border-y border-gb-seam">
              {itemsOf(section).map((item) => {
                const url = section.id === "providers" ? policyUrl(item.id) : undefined;
                return (
                  <div key={item.id} className="py-3.5">
                    <dt className="font-bold">
                      {url ? (
                        <a href={url} target="_blank" rel="noopener noreferrer" className={legalLink}>
                          {item.term}
                        </a>
                      ) : (
                        item.term
                      )}
                    </dt>
                    <dd className="mt-1 text-pretty text-gb-mute">
                      <LegalText>{item.text}</LegalText>
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
          {section.list && <LegalList items={section.list} />}
          <Paragraphs texts={section.after} />
          {section.id === "deletion" && (
            <p className="mt-3">
              <Link to="/delete-account" className={`${legalLink} inline-flex min-h-11 items-center`}>
                {t("privacy.deletionLink")}
              </Link>
            </p>
          )}
        </section>
      ))}
    </LegalPage>
  );
}

function Paragraphs({ texts = [] }: { texts?: string[] }) {
  return texts.map((text) => (
    <p key={text} className="mt-3 text-pretty">
      <LegalText>{text}</LegalText>
    </p>
  ));
}
