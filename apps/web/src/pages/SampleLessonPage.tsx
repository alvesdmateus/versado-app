import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { buttonClass } from "@versado/ui";
import { SecondaryButton } from "@/components/learning/ui";
import { useAuth } from "@/hooks/useAuth";
import { SAMPLE_LESSON } from "@/lib/sample-lesson";
import { usePageTitle } from "@/lib/page-title";
import { countVisit } from "@/lib/visits";
import { LessonPlayer } from "./LessonPage";

/** Started is the first move past the opening picture: opening the page alone also counts robots and bounces. */
function countProgress({ stage, completed }: { stage: number; completed?: boolean }) {
  if (completed) countVisit("sample_finished");
  else if (stage === 2) countVisit("sample_started");
}

/** One real lesson for anyone with the link. No account, nothing saved, and it never waits for the API. */
export function SampleLessonPage() {
  const { t } = useTranslation("landing");
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [play, setPlay] = useState(0);
  usePageTitle(t("meta.sample.title"));

  const again = <SecondaryButton onClick={() => setPlay((n) => n + 1)}>{t("end.again")}</SecondaryButton>;

  const end = (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-balance text-display">{t("end.title")}</h1>
        <p className="text-base text-gb-mute">{t(isAuthenticated ? "end.signedIn" : "end.body")}</p>
      </div>
      {isAuthenticated ? (
        <div className="flex flex-col gap-3">
          <Link to="/" className={buttonClass({ size: "lg", fullWidth: true })}>
            {t("end.back")}
          </Link>
          {again}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Link
            to="/auth/register"
            onClick={() => countVisit("sample_signup_opened")}
            className={buttonClass({ size: "lg", fullWidth: true })}
          >
            {t("createAccount")}
          </Link>
          {again}
          <p className="text-center text-sm text-gb-mute">
            {t("close.haveAccount")}{" "}
            <Link
              to="/auth/login"
              className="inline-flex min-h-11 items-center font-semibold text-gb-ink underline underline-offset-4 hover:decoration-2"
            >
              {t("signIn")}
            </Link>
          </p>
        </div>
      )}
    </>
  );

  return <LessonPlayer key={play} module={SAMPLE_LESSON} onExit={() => navigate("/")} sample={{ end, onProgress: countProgress }} />;
}
