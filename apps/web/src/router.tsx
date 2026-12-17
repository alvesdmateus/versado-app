import { createBrowserRouter, type RouteObject } from "react-router";
import { AuthLayout } from "./layouts/AuthLayout";
import { AppLayout } from "./layouts/AppLayout";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { VerifyEmailPage } from "./pages/VerifyEmailPage";
import { HomePage } from "./pages/HomePage";
import { DecksPage } from "./pages/DecksPage";
import { CommunityPage } from "./pages/CommunityPage";
import { ProfilePage } from "./pages/ProfilePage";
import { StudySessionPage } from "./pages/StudySessionPage";
import { DeckDetailPage } from "./pages/DeckDetailPage";
import { CommunityDetailPage } from "./pages/CommunityDetailPage";
import { BillingPage } from "./pages/BillingPage";
import { FluentPage } from "./pages/FluentPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { AuthCallbackPage } from "./pages/AuthCallbackPage";
import { OnboardingPage } from "./pages/OnboardingPage";
import { FlashcardSetupPage } from "./pages/FlashcardSetupPage";
import { TrackSelectionPage } from "./pages/TrackSelectionPage";
import { StudyHistoryPage } from "./pages/StudyHistoryPage";
import { StudyStatsPage } from "./pages/StudyStatsPage";
import { DiscoverPage } from "./pages/DiscoverPage";
import { PrivacyPolicyPage } from "./pages/PrivacyPolicyPage";
import { DeleteAccountPage } from "./pages/DeleteAccountPage";
import { TermsOfServicePage } from "./pages/TermsOfServicePage";
import { ExamPage } from "./pages/ExamPage";
import { TrackPage } from "./pages/TrackPage";
import { ChapterPage } from "./pages/ChapterPage";
import { LearnHubPage } from "./pages/LearnHubPage";
import { LessonPage } from "./pages/LessonPage";
import { LandingPage } from "./pages/LandingPage";
import { SampleLessonPage } from "./pages/SampleLessonPage";
import { SAMPLE_LESSON_PATH } from "./lib/public-pages";
import { ReviewPage } from "./pages/ReviewPage";
import { RouteErrorPage } from "./pages/RouteErrorPage";

const routes: RouteObject[] = [
  {
    path: "/auth",
    element: <AuthLayout />,
    children: [
      { path: "login", element: <LoginPage /> },
      { path: "register", element: <RegisterPage /> },
      { path: "forgot-password", element: <ForgotPasswordPage /> },
      { path: "reset-password", element: <ResetPasswordPage /> },
      { path: "verify-email", element: <VerifyEmailPage /> },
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
      { path: "tracks/:trackId", element: <TrackPage /> },
      { path: "tracks/:trackId/chapters/:chapterId", element: <ChapterPage /> },
      { path: "review", element: <ReviewPage /> },
      // Legacy flashcard system, kept as "Flashcards (custom)"
      { path: "flashcards", element: <HomePage /> },
      { path: "decks", element: <DecksPage /> },
      { path: "decks/:deckId", element: <DeckDetailPage /> },
      { path: "discover", element: <DiscoverPage /> },
      { path: "community", element: <CommunityPage /> },
      { path: "community/:deckId", element: <CommunityDetailPage /> },
      { path: "profile", element: <ProfilePage /> },
      { path: "billing", element: <BillingPage /> },
      { path: "fluent", element: <FluentPage /> },
      { path: "history", element: <StudyHistoryPage /> },
      { path: "stats", element: <StudyStatsPage /> },
      { path: "not-found", element: <NotFoundPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
  {
    path: SAMPLE_LESSON_PATH,
    element: <SampleLessonPage />,
  },
  {
    path: "/privacy",
    element: <PrivacyPolicyPage />,
  },
  {
    path: "/delete-account",
    element: <DeleteAccountPage />,
  },
  {
    path: "/terms",
    element: <TermsOfServicePage />,
  },
  {
    path: "/select-track",
    element: (
      <ProtectedRoute>
        <TrackSelectionPage />
      </ProtectedRoute>
    ),
  },
  {
    path: "/onboarding",
    element: (
      <ProtectedRoute>
        <OnboardingPage />
      </ProtectedRoute>
    ),
  },
  {
    // Legacy flashcard setup, unlinked; it lived at /onboarding before Ori's guide.
    path: "/onboarding/flashcards",
    element: (
      <ProtectedRoute>
        <FlashcardSetupPage />
      </ProtectedRoute>
    ),
  },
  {
    path: "/study/:deckId",
    element: (
      <ProtectedRoute>
        <StudySessionPage />
      </ProtectedRoute>
    ),
  },
  {
    path: "/tracks/:trackId/chapters/:chapterId/lessons/:lessonId",
    element: (
      <ProtectedRoute>
        <LessonPage />
      </ProtectedRoute>
    ),
  },
  {
    // Legacy lesson URL: redirects to the nested one once the module loads.
    path: "/learn/:moduleId",
    element: (
      <ProtectedRoute>
        <LessonPage />
      </ProtectedRoute>
    ),
  },
  {
    path: "/exam",
    element: (
      <ProtectedRoute>
        <ExamPage />
      </ProtectedRoute>
    ),
  },
];

/** One parent over every page, so a crash in any of them shows our error page instead of React Router's. */
export const router = createBrowserRouter([{ errorElement: <RouteErrorPage />, children: routes }]);
