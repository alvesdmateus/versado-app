import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Logo, buttonClass } from "@versado/ui";
import { HeroBoard } from "@/components/landing/HeroBoard";
import { LessonSteps } from "@/components/landing/LessonSteps";
import { useTheme } from "@/contexts/ThemeContext";
import { usePageTitle } from "@/lib/page-title";
import { SAMPLE_LESSON_PATH } from "@/lib/public-pages";

const COURSES = ["mathematics", "programming", "electronics"] as const;

const textLink = "inline-flex min-h-11 min-w-11 items-center font-semibold text-gb-ink underline-offset-4 hover:underline";

/**
 * What a signed-out visitor sees at `/`. Its main element is a board they can use. Signing in stays one press
 * away: the Android app opens this address too. No prices here, ever (see `isTwaSession`).
 */
export function LandingPage() {
  const { t, i18n } = useTranslation("landing");
  usePageTitle(t("meta.home.title"));

  return (
    <div className="gb-surface min-h-dvh" lang={i18n.language}>
      <header className="border-b border-gb-seam pt-[env(safe-area-inset-top)]">
        <div className="gb-landing flex h-14 items-center justify-between">
          <span className="flex items-center gap-2 text-[19px] font-extrabold tracking-tight">
            <Logo size="xs" />
            Versado
          </span>
          <Link to="/auth/login" className={buttonClass({ variant: "secondary", size: "md" })}>
            {t("signIn")}
          </Link>
        </div>
      </header>

      <main>
        <section className="gb-hero">
          <div className="gb-hero-words">
            <h1 className="text-balance text-[clamp(2rem,9vw,2.5rem)] font-extrabold leading-[1.04] tracking-[-0.03em] max-lg:short:text-display lg:text-[clamp(3rem,4.6vw,4.25rem)]">
              {t("hero.title")}
            </h1>
            <p className="mt-2 text-pretty text-base text-gb-mute lg:mt-5 lg:text-xl lg:font-normal lg:tracking-normal">{t("hero.support")}</p>
          </div>
          <div className="gb-hero-board">
            <HeroBoard />
          </div>
          <div className="gb-hero-action">
            <Link to={SAMPLE_LESSON_PATH} className={buttonClass({ size: "lg", className: "w-full lg:w-auto lg:min-w-64" })}>
              {t("play")}
            </Link>
            <p className="mt-2 text-center text-sm text-gb-mute lg:text-left">{t("hero.note")}</p>
          </div>
        </section>

        <section className="gb-landing pt-16 lg:pt-28">
          <h2 className="pb-5 text-balance text-display">{t("steps.title")}</h2>
          <LessonSteps />
        </section>

        <section className="gb-landing pt-16 lg:pt-28">
          <h2 className="pb-6 text-balance text-display">{t("courses.title")}</h2>
          <ul className="grid gap-10 md:grid-cols-3 md:gap-6 lg:gap-8">
            {COURSES.map((course) => (
              <li key={course}>
                <CoursePicture course={course} alt={t(`courses.${course}.imageAlt`)} />
                <h3 className="mt-4 text-lg font-extrabold">{t(`courses.${course}.title`)}</h3>
                <p className="mt-1 max-w-[60ch] text-pretty text-base text-gb-mute">{t(`courses.${course}.body`)}</p>
              </li>
            ))}
          </ul>
          {!i18n.language.startsWith("en") && <p className="mt-8 text-sm text-gb-mute">{t("courses.english")}</p>}
        </section>

        <section className="gb-landing py-16 lg:py-28">
          <div className="flex flex-col gap-6 border-t border-gb-ink pt-8 lg:flex-row lg:items-end lg:justify-between lg:pt-10">
            <div>
              <h2 className="text-balance text-display">{t("close.title")}</h2>
              <p className="mt-2 max-w-[52ch] text-pretty text-base text-gb-mute">{t("close.body")}</p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">
              <Link to={SAMPLE_LESSON_PATH} className={buttonClass({ size: "lg", className: "sm:min-w-48" })}>
                {t("play")}
              </Link>
              <Link to="/auth/register" className={buttonClass({ variant: "secondary", size: "lg", className: "sm:min-w-48" })}>
                {t("createAccount")}
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-gb-seam pb-[env(safe-area-inset-bottom)]">
        <div className="gb-landing flex flex-wrap items-center justify-between gap-x-8 py-3 text-sm text-gb-mute">
          <p>
            {t("close.haveAccount")}{" "}
            <Link to="/auth/login" className={textLink}>
              {t("signIn")}
            </Link>
          </p>
          <nav className="flex gap-6">
            <Link to="/terms" className={textLink}>
              {t("terms")}
            </Link>
            <Link to="/privacy" className={textLink}>
              {t("privacy")}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

/** A board from that course's lessons, drawn by `brand/previews` in both themes. */
function CoursePicture({ course, alt }: { course: string; alt: string }) {
  const { isDark } = useTheme();
  return (
    <img
      src={`/images/landing/${course}-${isDark ? "dark" : "light"}.webp`}
      alt={alt}
      width={800}
      height={600}
      loading="lazy"
      decoding="async"
      className="block h-auto w-full rounded-panel border border-gb-seam"
    />
  );
}
