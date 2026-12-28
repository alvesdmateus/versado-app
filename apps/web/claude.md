# @versado/web

The React app (Vite, React Router v7, Tailwind v4). Product rules are in the root `claude.md`, the look in `DESIGN.md`,
who it is for in `PRODUCT.md`.

## Structure

```
src/
  main.tsx          # Entry point
  router.tsx        # Every route; pages load on demand through lazyPage
  index.css         # Tokens (--color-gb-*, --color-band-*), the .gb-* classes and the timings of touch
  sw.ts             # Service worker: offline pages and updates
  pages/            # One file per route
  layouts/          # AppLayout (tab bar, banners)
  contexts/         # Auth, theme, track, toast, sync
  hooks/            # useAuth, useOpenLesson, useLeave, useTapGuard, useOnReconnect, ...
  lib/              # API clients (*-api.ts) and pure helpers
  i18n/locales/     # en, pt, es, fr, de: one JSON file per namespace
  components/
    learning/       # Lesson controls, feedback and page frames; the boards are in interactives/
    ori/            # The guide: state machine, voice, perch
    flashcards/     # Page frame and states of the flashcard screens
    shared/         # Modal, Toast, ConfirmDialog, ErrorBoundary, offline and loading screens
```

## Rules

- `@/*` maps to `src/*`. Shared parts come from `@versado/ui`, types and rules from `@versado/core`.
- Text goes through `react-i18next`, in all five languages at once; `i18n/languages.test.ts` checks that no key is missing.
- Courses and lessons are written in English: put `lang={CONTENT_LANG}` on their titles, prompts and words. The page itself follows
  the app's language, so a screen reader changes voice where it should.
- API data goes through `lib/*-api.ts` (`apiClient` refreshes the session and retries). Never call `fetch` from a page.
- A page has four states: loading, failed (with a retry, and `useOnReconnect`), empty, ready. Use the ready-made blocks:
  `LoadingBlock` and `ErrorBlock` for Learn, `LoadingRows` and `LoadFailed` for flashcards.
- Movement reads `usePrefersReducedMotion` from `lib/motion.ts` (in styles: `motion-reduce`, `motion-safe`), which also knows the
  choice in Profile; the still version shows the same steps.
- A page that holds lessons opens one with `useOpenLesson` (`useContinueLesson` for its one Continue button), never with `navigate`: it hands the
  lesson over, moves its picture and says where Back leads. Its data comes from `useLearnRead`, so Back finds the page as it was.
- A new board is registered in `components/learning/interactives/index.ts` under the lesson's `interactive` key.

## Commands

```bash
bun run dev        # port 5173
bun run typecheck
bun run build      # type check, then dist/
bun run size       # what the first screen downloads; run build first
bun test           # co-located *.test.ts(x), in happy-dom
```

On a busy computer one `bun test` run over every file can miss its time limits and carry a failure into the next file.
Run the files you changed on their own: `bun test src/pages/LessonPage.test.tsx`.

Browser tests are in `e2e/tests` at the root. `every-screen` (learning) and `account-screens` (everything around it) check size, contrast
and fit; add a new page to one of them. Those that import `stub-api.ts` need only this app, not the API or the database.
