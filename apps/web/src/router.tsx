import { Suspense } from "react";
import { createBrowserRouter, matchRoutes, Navigate, Outlet, type RouteObject } from "react-router";
import { AuthLayout } from "./layouts/AuthLayout";
import { AppLayout } from "./layouts/AppLayout";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { AuthCallbackPage } from "./pages/AuthCallbackPage";
import { LearnHubPage } from "./pages/LearnHubPage";
import { ErrorScreen } from "./components/shared/ErrorScreen";
import { LoadingScreen } from "./components/shared/LoadingScreen";
import { loadOri, OriProvider } from "./components/ori";
import { lazyPage, type LazyPage } from "./components/shared/lazy-page";
import { LessonPage } from "./components/learning/lesson-file";
import { SAMPLE_LESSON_PATH } from "./lib/public-pages";
import { wasSignedIn } from "./lib/signed-out";
import { LegacyMarketDeck } from "./components/marketplace/LegacyMarketDeck";

// The first load carries sign-in and the Learn hub (imported above). Every other page is downloaded when it is
// opened, and the lesson player as soon as a page that leads to lessons has loaded (`lesson-file.ts`).
// `scripts/first-load.ts` holds the first load to a size limit.
const RegisterPage = lazyPage(() => import("./pages/RegisterPage").then((m) => m.RegisterPage));
const ForgotPasswordPage = lazyPage(() => import("./pages/ForgotPasswordPage").then((m) => m.ForgotPasswordPage));
const ResetPasswordPage = lazyPage(() => import("./pages/ResetPasswordPage").then((m) => m.ResetPasswordPage));
const VerifyEmailPage = lazyPage(() => import("./pages/VerifyEmailPage").then((m) => m.VerifyEmailPage));
const HomePage = lazyPage(() => import("./pages/HomePage").then((m) => m.HomePage));
const DecksPage = lazyPage(() => import("./pages/DecksPage").then((m) => m.DecksPage));
const CommunityPage = lazyPage(() => import("./pages/CommunityPage").then((m) => m.CommunityPage));
const ProfilePage = lazyPage(() => import("./pages/ProfilePage").then((m) => m.ProfilePage));
const UnderstandingPage = lazyPage(() => import("./pages/UnderstandingPage").then((m) => m.UnderstandingPage));
const StudySessionPage = lazyPage(() => import("./pages/StudySessionPage").then((m) => m.StudySessionPage), { fullScreen: true });
const DeckDetailPage = lazyPage(() => import("./pages/DeckDetailPage").then((m) => m.DeckDetailPage));
const CommunityDetailPage = lazyPage(() => import("./pages/CommunityDetailPage").then((m) => m.CommunityDetailPage));
const BillingPage = lazyPage(() => import("./pages/BillingPage").then((m) => m.BillingPage));
const FluentPage = lazyPage(() => import("./pages/FluentPage").then((m) => m.FluentPage));
const NotFoundPage = lazyPage(() => import("./pages/NotFoundPage").then((m) => m.NotFoundPage));
// Ori leads the guide, so it opens with him drawn (or without him, if only his file failed).
const OnboardingPage = lazyPage(
  () => Promise.all([import("./pages/OnboardingPage"), loadOri()]).then(([m]) => m.OnboardingPage),
  { fullScreen: true }
);
const FlashcardSetupPage = lazyPage(() => import("./pages/FlashcardSetupPage").then((m) => m.FlashcardSetupPage), { fullScreen: true });
const TrackSelectionPage = lazyPage(() => import("./pages/TrackSelectionPage").then((m) => m.TrackSelectionPage), { fullScreen: true });
const StudyHistoryPage = lazyPage(() => import("./pages/StudyHistoryPage").then((m) => m.StudyHistoryPage));
const StudyStatsPage = lazyPage(() => import("./pages/StudyStatsPage").then((m) => m.StudyStatsPage));
const DiscoverPage = lazyPage(() => import("./pages/DiscoverPage").then((m) => m.DiscoverPage));
const PrivacyPolicyPage = lazyPage(() => import("./pages/PrivacyPolicyPage").then((m) => m.PrivacyPolicyPage), { fullScreen: true });
const DeleteAccountPage = lazyPage(() => import("./pages/DeleteAccountPage").then((m) => m.DeleteAccountPage), { fullScreen: true });
const TermsOfServicePage = lazyPage(() => import("./pages/TermsOfServicePage").then((m) => m.TermsOfServicePage), { fullScreen: true });
const ExamPage = lazyPage(() => import("./pages/ExamPage").then((m) => m.ExamPage), { fullScreen: true });
const TrackPage = lazyPage(() => import("./pages/TrackPage").then((m) => m.TrackPage));
const ChapterPage = lazyPage(() => import("./pages/ChapterPage").then((m) => m.ChapterPage));
const LandingPage = lazyPage(() => import("./pages/LandingPage").then((m) => m.LandingPage), { fullScreen: true });
const SampleLessonPage = lazyPage(() => import("./pages/SampleLessonPage").then((m) => m.SampleLessonPage), { fullScreen: true });
const ReviewPage = lazyPage(() => import("./pages/ReviewPage").then((m) => m.ReviewPage));

/** A route to a page of its own file. The handle lets the address bar's page start downloading early (below). */
const open = (path: string, Page: LazyPage): RouteObject => ({ path, element: <Page />, handle: Page });

/** The same, for a page outside the app's layout that needs an account. */
const openSignedIn = (path: string, Page: LazyPage): RouteObject => ({
  path,
  element: (
    <ProtectedRoute>
      <Page />
    </ProtectedRoute>
  ),
  handle: Page,
});

const screens: RouteObject[] = [
  {
    path: "/auth",
    element: <AuthLayout />,
    children: [
      { path: "login", element: <LoginPage /> },
      open("register", RegisterPage),
      open("forgot-password", ForgotPasswordPage),
      open("reset-password", ResetPasswordPage),
      open("verify-email", VerifyEmailPage),
      { path: "callback", element: <AuthCallbackPage /> },
    ],
  },
  {
    path: "/",
    element: (
      <ProtectedRoute publicHome={<LandingPage />}>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      // Skill-track learning (core loop)
      { index: true, element: <LearnHubPage /> },
      open("tracks/:trackId", TrackPage),
      open("tracks/:trackId/chapters/:chapterId", ChapterPage),
      open("review", ReviewPage),
      // Legacy flashcard system, kept as "Flashcards (custom)"
      open("flashcards", HomePage),
      open("decks", DecksPage),
      open("decks/:deckId", DeckDetailPage),
      open("discover", DiscoverPage),
      open("community", CommunityPage),
      open("community/:deckId", CommunityDetailPage),
      // The shared decks lived at /market before; old links still arrive.
      { path: "market", element: <Navigate to="/community" replace /> },
      { path: "market/:deckId", element: <LegacyMarketDeck /> },
      open("profile", ProfilePage),
      open("profile/understanding", UnderstandingPage),
      open("billing", BillingPage),
      open("fluent", FluentPage),
      open("history", StudyHistoryPage),
      open("stats", StudyStatsPage),
      open("not-found", NotFoundPage),
      open("*", NotFoundPage),
    ],
  },
  open(SAMPLE_LESSON_PATH, SampleLessonPage),
  open("/privacy", PrivacyPolicyPage),
  open("/delete-account", DeleteAccountPage),
  open("/terms", TermsOfServicePage),
  openSignedIn("/select-track", TrackSelectionPage),
  openSignedIn("/onboarding", OnboardingPage),
  // Legacy flashcard setup, unlinked; it lived at /onboarding before Ori's guide.
  openSignedIn("/onboarding/flashcards", FlashcardSetupPage),
  openSignedIn("/study/:deckId", StudySessionPage),
  openSignedIn("/tracks/:trackId/chapters/:chapterId/lessons/:lessonId", LessonPage),
  // Legacy lesson URL: redirects to the nested one once the module loads.
  openSignedIn("/learn/:moduleId", LessonPage),
  openSignedIn("/exam", ExamPage),
];

// Start on the opened address's own file now, instead of after the API has answered about the session.
for (const { route } of matchRoutes(screens, window.location) ?? []) (route.handle as LazyPage | undefined)?.preload().catch(() => {});
if (window.location.pathname === "/" && !wasSignedIn()) LandingPage.preload().catch(() => {});

export const router = createBrowserRouter([
  {
    // Waits for the learner's language file, behind the same picture as the splash screen.
    element: (
      <Suspense fallback={<LoadingScreen />}>
        <OriProvider>
          <Outlet />
        </OriProvider>
      </Suspense>
    ),
    // A crash in any page ends here. Without it React Router shows its own developer screen.
    errorElement: <ErrorScreen />,
    children: screens,
  },
]);
