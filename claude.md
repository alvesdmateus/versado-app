# Versado

Interactive learning app for **skill tracks** (mathematics, software development, science, …),
built on cognitive science. Monorepo — React PWA + Hono API + PostgreSQL.

## IMPORTANT — The Learning Bible

@intuitive_interactive_learning.md

`intuitive_interactive_learning.md` (repo root) is the **source of truth** for product, instructional
design and UI decisions. Every lesson, screen, navigation change and feature must comply with it.
When a request conflicts with it, point out the conflict before implementing.

Non-negotiables (summary — the file wins on any detail):

- **4-stage lesson blueprint:** Anchoring (visual, zero jargon) → Guided exploration (1–2 controls,
  60fps causal feedback) → Prediction gate (commit before reveal) → Symbolic formalization (color-mapped).
- **Cognitive load:** max 2 simultaneous variables, ~25 on-screen words per scene, labels anchored to
  the elements they describe (no detached legends), 15–30s micro-scenes.
- **ICAP:** aim for Constructive/Interactive; passive content < 10s. Feedback is **diagnostic**
  (show the visual discrepancy), never a generic "Correct/Incorrect".
- **Retention:** retrieval before fluency; spaced + interleaved review of mastered concepts.
- Every new module is specified with the **YAML module template** before UI implementation and
  passes the **pre-production checklist** before shipping.

## Product Direction

Versado is moving **from a flashcard app to skill-track learning**. A track (e.g. Math, Software
Development, Science) is a sequence of interactive modules following the bible. Flashcards are no
longer the core loop; the existing flashcard system is **preserved** (see Legacy) and will later be
repurposed — most likely as the spaced-review / retrieval layer (`retention_hooks`) of tracks.

Principles for the refactor:

- The primary navigation serves learning a track; features that don't serve that (social feed,
  marketplace/community, creator discovery, upsell-first screens) are demoted or removed from the
  main flow — not deleted — until re-evaluated against the bible.
- Don't delete flashcard code, tables or endpoints without explicit approval.
- Motion is functional, not decorative: animation exists to show cause and effect, anchor intuition
  (Stage 1) or confirm a state change. Respect `prefers-reduced-motion`.

## Skill-Track Learning (core loop)

- **Domain (`packages/core/src/learning/`):** Course (`LearningTrack`; track = course in code/API) →
  ordered `LearningChapter`s → ordered `LearningModule`s (lessons; spec = the bible's YAML template as data)
  → per-user `ModuleProgress` (stage 1–4, prediction attempts, SM-2 review state).
  `LearningService` holds the rules (unlock by previous/prerequisites, mandatory correct prediction before
  completion, first review +24h then SM-2). Storage is pluggable through `LearningRepositories` ports:
  `createMemoryLearningRepositories()` (tests/dev) and the Drizzle adapter `apps/api/src/repositories/`.
- **Schemas (`packages/validation/src/learning.ts`):** `moduleSpecSchema` enforces the bible as hard limits
  (≤2 controls, ≤25-word budget, ≤12-word prompts, anchoring ≤10s). Content that breaks it cannot be seeded.
- **Content:** authored in `apps/api/src/content/*.ts` (English first): `mathematics.ts` exports the
  Mathematics course, Algebra chapter and its 15 lessons; `vectors.ts` the Vectors & matrices chapter
  (point → vector → vector sum → matrix stretch → matrix columns; opens after the first lesson). Sources nest `{ track, chapters: [{ chapter, modules }] }`;
  the loader validates parents and returns chapters plus flat ordered modules. Validated by `content.test.ts`,
  upserted track → chapters → modules with `bun run db:seed-learning` (also in `start:prod`). Tables:
  `learning_tracks`, `learning_chapters`, `learning_modules`, `module_progress` (`0011_skill_tracks`;
  `0012_course_chapters` moves existing modules/preferences without changing module ids or progress).
- **API:** `/api/learn/tracks`, `/tracks/:id`, `/modules/:id`, `POST /modules/:id/progress`,
  `GET /reviews/due`, `POST /modules/:id/review`, `GET /understanding`.
- **Web:** `/` Learn hub (the next lesson in a Continue panel, one row for due checks, then the other tracks grouped by domain under `PegDivider`s),
  `/tracks/:trackId` (course: chapters in order, one `PegDivider` each; the current chapter opens into Continue),
  `/tracks/:trackId/chapters/:chapterId` (the chapter's peg path), `/tracks/:trackId/chapters/:chapterId/lessons/:lessonId`
  (full-screen 4-stage lesson; exits back to its chapter; build URLs with `lib/learn-routes.ts`; legacy `/learn/:moduleId` redirects),
  `/review` (spaced, interleaved prediction checks), `/select-track`. Signed out, `/` is the landing page and
  `/try/square-of-a-sum` plays one real lesson with nothing saved (`LessonPlayer`'s `sample` prop; the lesson is bundled from
  `apps/api/src/content/square-of-a-sum.ts`, so it never waits for the API). A public page needs an entry in
  `apps/web/src/lib/public-pages.ts`: the build (`vite-public-pages.ts`) writes its link-preview tags into its own HTML file and
  the sitemap. Redraw preview images with `brand/previews/capture.ts`. Interactives live in
  `apps/web/src/components/learning/interactives/` and are keyed by `module.interactive`
  (`InteractiveDefinition`: Board, initialValues, predictionControls, solve, evaluate, formatDelta).
- **Understanding (`/profile/understanding`, from Profile):** one rule, `core/learning/mastery.ts`, scores a lesson from its spaced checks
  only (weak, growing, solid; none before the first check), and a chapter or subject from three checked lessons on. Every score carries its
  number of checks and last date. Skill-track exams will feed the same rule once they exist; the flashcard exam never does.
- **Interactives:** `area-product`, `binomial-square`, `complete-square` (x² + the whole strip b in the prediction;
  it splits and wraps on reveal; named misses "whole", "linear", "half"), `slope-intercept` (modes by exposed controls: m | c | m+c),
  `parabola` (a | h+k | b+c | k-only roots view), `line-intersection`, `line-pair` (fixed line + moving m2/b2; predict 0 / 1 / endless crossings from the stubs;
  "alwaysOne", "endless", "sameLine", "crosses"; `ControlDef.choiceLabels` for word answers), `plane-point` (x, y address),
  `vector-move` (dx, dy from a start; names "position" = gave the destination's address),
  `vector-path` (two moves tip to tail + shortcut; "partial"), `matrix-transform` (stretch: a+d on an F flag |
  columns: lean the up arrow, predict a point's image with a marker; "swap", "unmoved", "transpose").
  Chapter 2 extension boards (published; contracts in the `vectors.ts` header): `matrix-turn` (quarter turns;
  "clockwise", "swap"), `matrix-order` (stretch/turn order; "reversed"), `matrix-area` (diagonal a·d signed area | collapse angle;
  "unsigned", "thin", "perpendicular"), `matrix-inverse` (rewind + undo stretches; "negate", "same", "subtract"),
  `matrix-system` (input x so Ax hits the pin; "destination"), `matrix-eigenvector` (probe angle; "sideways").
  Chapters 3–5 boards (published; contracts in each content file's header): `circle-trig` (radians | sin/cos
  shadows | tangent wall | identity squares), `circle-wave` (amplitude rail + spin speed), `growth-race`, `exponent-ribbon`,
  `compound-growth` (e as a ceiling), `doubling-machine` (log as step count), `log-ruler`, `calculus-slope` (secant →
  tangent | derivative trail | extrema), `calculus-area` (Riemann strips | accumulation rate).
  Electronics (`electronics.ts`; chapters 1 and 2 are published, the rest is draft): one board,
  `breadboard` (17 modes in `breadboard/scenes.ts`, graded by `lib/circuit`; `turned: 1` turns the battery round;
  `build: 2` makes the learner's own wiring the prediction, committed with Power: `InteractiveDefinition.build`, opt-in, unused so far).
  Artificial Intelligence (`ai.ts`, `ai-neurons.ts`, `ai-training.ts`, `ai-attention.ts`, spec `curriculum_specification_artificial_intelligence.md`; chapters 1 to 4 are published): `rule-fit`
  (guess | miss | bend), `downhill` (feel | rate), `neuron` (add | wake), `neuron-border` (one | layer), `digit-layers`, `blame-chain` (chain | share | votes), `twin-valleys`, `token-cutter`, `word-arrows` (step | agree | fact) and `attention` (shares | look); example words on boards stay English in every language. Colours for the whole course: what goes in blue, the true answer emerald, what the
  machine may change violet, what it says ink, a miss dashed ink.
  `solve`/`evaluate` receive the spec (mode + `fixed`). Shared `Arrow` lives in `board-kit.tsx`.
- **Quantity colours:** first quantity (x, a) blue, second (y, b) emerald, independent third (z, c) violet, their product (ab) ink:
  `QUANTITY` in `components/learning/bands.ts`. `colorMapping` accepts `ink`; controls never do. the Vectors, Trigonometry, Algebra and Calculus chapters follow it so far, the rest per `docs/colour-roles-mathematics.md` (add a finished chapter to `colour-roles.test.ts`);
  check by eye at `brand/previews/index.html?shot=roles` on the dev server.
- **Lesson thumbnails:** `components/learning/thumbnails.ts` holds one still diagram per lesson id on a 6 × 6 grid (all of Algebra so far);
  every new published Algebra lesson needs one (`thumbnails.test.tsx`).
- **Control pattern (axis rails, app-wide):** a variable that moves something along a board axis is a
  rail drawn by the board in its own coordinates — horizontal for x, vertical for y — with the thumb
  level with the element it moves (`interactives/rail.tsx`: `AxisRail`/`Rails`, `svgPoint` for pointer →
  board coordinates). Bind it in `InteractiveDefinition.axes`; boards reserve a fixed `gutter` so they
  never resize between stages. Parameters with no axis position (slope, curvature, totals) stay
  `BandSlider`s under the board. Boards receive every active control in `BoardProps.input` and also
  offer **in-plane handles** for the same variables (`PlaneHandle` on vertices/intercepts, `DragArea`
  on lines and curves, via `useBoardInput` which snaps and respects locks); rails stay the keyboard path.
  Empty board scrolls the page: anything dragged takes `ref={holdsTouch}` (`rail.tsx`), because Chrome ignores `touch-action` inside an SVG.
  Arrows are taken by their whole body (`ArrowBody`: pulls the tip, or `aim` to turn), not only the tip. A free
  arrow can also be carried (`ArrowCarry`, solid bead; Stage 2 only, its spot is board state, never a control):
  `vector-move` keeps its counts at any start, `vector-path` clicks the second move onto the first's tip or beside
  it (parallelogram). Never offer a carry at the prediction gate: it would draw the answer.
  A computed result the learner predicts is a **multiple choice** (`ControlDef.choices` → `ChoiceGrid`),
  not a slider; build wrong options from named misconceptions so feedback stays diagnostic.
- **Pieces for blanks (`components/learning/tokens.tsx`):** an answer the learner assembles is a control with
  `ControlDef.piece`: `"value"` fills a gap in a line, `"line"` puts lines of a program in order (at most two blanks, the
  bible's limit; the other lines are given; only in prediction and practice). The controls share one tray of `choices`; the board marks blanks with `data-slot`; drag or
  tap to place, tap to take back (`onClear`). Used by `name-box` write practice; the answer always runs on the board.
- **Building blocks first:** `stage2Exploration.fixed` holds parameters constant so one idea is explored alone
  (e.g. slope with c = 0, then intercept with m = 1) before modules combine them.
  When a lesson has two controls, `stage2Exploration.first` names the one to try alone before both are offered.
- **Practice (optional `spec.practice`):** faded worked examples after formalization —
  guided → assisted (`presetControls` locked at their solved value) → autonomous; the schema forbids
  adding help back. `adaptiveFeedback.onSignError` names direction mistakes the interactive detects.
- **Review questions (`retentionHooks.reviewVariants`):** 1–4 more questions of the same kind; checks take turns
  (`lib/review-turns.ts`, noted per account on the device; `reviewSpec(spec, turn)` gives the lesson as that question asks it).
  `review-boards.test.tsx` runs each through `solve`, `evaluate`, its named misses and its marks; `short-phone.spec.ts` checks the fit.
  After a third miss and its worked correction the learner may take the next question: never stored or sent, the miss stands.
  Sessions keep apart chapters, then board families (`FAMILIES` in `core/learning/review-queue.ts`), then boards: add a new board there.
- **Adding a module:** fill in the brief in `docs/author-guide.md` (which form, which misses, colours, checks) → write its spec in content (YAML template fields) → add or reuse an interactive →
  run `bun test` in `apps/api/src/content` → seed. Pass the bible's pre-production checklist.
- **Visual world:** "Geoboard & Bands" — see `apps/web/PRODUCT.md`, `apps/web/DESIGN.md` and the
  direction contract in `apps/web/.impeccable/surfaces/`. Tokens: `--color-gb-*`, `--color-band-*`, `.gb-*`
  classes in `apps/web/src/index.css`. Colour lives only on the board; chrome is graphite on frosted white.
  It covers the whole app: build screens from `@versado/ui`; `legacy-bridge.css` restyles older pages until they are rebuilt.

## Skills for this project

- **impeccable** — required for UI work: design/redesign of screens, `animate` for in-app motion and
  micro-interactions, and an **audit of every new or refactored screen** before it is considered done.
  `DESIGN.md` (when present) is the design-system record.
- **video-shotcraft / lemo-opuscar** — Remotion/coded motion-graphics *videos* (lesson explainers,
  Stage-1 anchoring clips, promos). Not for interactive in-app components.
- **graphify** — use for codebase questions when `graphify-out/` exists.

## Deployment & Infrastructure

- **Web:** Vercel (React PWA) · **API:** Render (Hono/Bun) · **DB:** Neon (serverless PostgreSQL)
- **Target:** Mobile-first PWA → Android TWA on Google Play Console (`versado-android/`)

## Architecture

```
apps/
  web/              # React PWA (Vite + React Router v7)
  api/              # Hono REST API (Bun + Drizzle + PostgreSQL)
packages/
  core/             # Domain entities, repositories, services, tracks (src/tracks.ts)
  ui/               # React components + design tokens (Tailwind v4)
  storage/          # Storage adapters (IndexedDB)
  algorithms/       # SM-2 spaced repetition
  validation/       # Zod schemas (shared client/server)
  auth/             # Auth types + constants
```

## Commands

```bash
bun run dev:web      # Start web dev server (port 5173)
bun run dev:api      # Start API server (port 3000)
bun run typecheck    # Type check all packages
bun run build        # Build all packages
```

```bash
cd apps/api
bun run db:generate  # Generate Drizzle migrations
bun run db:migrate   # Run migrations
bun run db:studio    # Open Drizzle Studio
```

Docker: `docker compose up -d` starts PostgreSQL on port **5433** (5432 may be used by other projects).

## Workspace Conventions

- Package naming: `@versado/<name>`, deps via `workspace:*`
- Each package has own `package.json`, `tsconfig.json`
- Barrel exports via `index.ts` in each module
- Co-located tests: `*.test.ts` alongside source

## Frontend Patterns (apps/web)

- **Routing:** React Router v7 `createBrowserRouter` (`src/router.tsx`). Layout route wraps `AppLayout`
  (includes `BottomNav`); `ProtectedRoute` guards auth. `AppLayout` redirects new users to
  `/select-track`. Tabs: Learn · Review · Flashcards · Profile, at the bottom, or in a side rail from 840px
  (`useWideScreen`). Learn pages sit in `LearnPage`, whose container query gives two columns from 44rem.
- **Starting the app:** new versions wait for the learner (`lib/app-update.ts`; a screen that must never be interrupted goes in its
  `LEARNING` list). The service worker answers every page with the app shell, so pages open offline. `ProtectedRoute` shows
  `OfflineScreen` while the session is unknown, and sends an ended one to sign-in with a way back (`lib/return-path.ts`, in-app
  paths only). `e2e/tests/app-start.spec.ts` tests all of it on a production build (`production-app.ts`); the dev server has no
  service worker. The oldest supported browsers are the build target (`supported-browsers.ts`, Chrome 111); an inline script in
  `index.html` checks for them by feature and shows older ones an update message. Keep that script in old syntax.
- **Legacy flashcard tracks:** `packages/core/src/tracks.ts` (`TRACKS`) / `useTrack()` — the web app now always
  runs them as `custom`; CKA/AWS/DevOps are no longer offered. Skill tracks use `activeLearningTrackId`.
- **First load:** only sign-in and the Learn hub are imported in `router.tsx`; every other page (the lesson player: `learning/lesson-file.ts`) is a
  `lazyPage` (`components/shared/lazy-page.tsx`: quiet wait, retry, reload after a deploy). CI fails when the first load
  passes the budget in `apps/web/scripts/first-load.ts` (`bun run size` after a build).
- **i18n:** `react-i18next`, 5 languages — never hardcode user-facing strings. English is in the first load, each other
  language is its own file: add a new namespace to all five `i18n/locales/<lang>/index.ts`.
- **UI imports:**
  ```typescript
  import { Button, Input, CircularProgress } from "@versado/ui";
  import { cn } from "@versado/ui";                    // NOT @versado/ui/lib
  import { Modal, ConfirmDialog } from "@/components/shared";
  ```
- **Shared components (components/shared/):** `Modal`, `Toast`/`ToastContext` (`showToast`),
  `ConfirmDialog`, `EmptyState`, `DropdownMenu`, `Textarea`, `Skeleton` variants, `ErrorBoundary`.
- **Ori (`components/ori/`):** one mascot for the app. `OriProvider` (router root) draws him on the open screen's `OriPerch`; `machine.ts`
  holds what he may do, `oriCompanion` (full, hints, hidden) is the learner's choice. Rules in `DESIGN.md`, Ori.
  Poses (`onboarding/Ori.tsx`) and sounds (`voice.ts`) load apart from the app; review them at `/ori-preview.html` on the dev server.
- **State:** local `useState`; API data fetched in `useEffect`; optimistic updates with revert on
  failure; modals as `[isOpen, setIsOpen]` rendered at the bottom of JSX.

## Backend Patterns (apps/api)

- Hono + Drizzle ORM + PostgreSQL (JSONB for preferences/stats/settings).
- **Auth:** JWT access (15min) + refresh (7d, rotation), bcrypt, Google OAuth.
  Middleware chain: CORS → rate limit → secure headers → auth → routes.
- **Validation:** shared Zod schemas in `@versado/validation`; API uses `validate(schema, body)`.
- Payments: Stripe (subscriptions + purchases). Email: Resend. `syncSubscription` re-reads the subscription from
  Stripe on every webhook, because payloads use the dashboard endpoint's API version, not the SDK's. Access is granted
  by the webhook and by `POST /api/billing/confirm` on return. `STRIPE_PRODUCT_ID_FLUENT` lists every Fluent product.

## Legacy: Flashcard System (preserved)

Kept working and untouched unless a task says otherwise; to be repurposed later.

- **Pages:** `HomePage` (now `/flashcards`), `DecksPage` (/decks), `DeckDetailPage` (/decks/:deckId),
  `StudySessionPage` (/study/:deckId), `ExamPage` (/exam), `StudyHistoryPage`, `StudyStatsPage`,
  `DiscoverPage`, `CommunityPage`/`CommunityDetailPage`, `FluentPage`, `BillingPage`.
- **API modules (web lib/):** `deck-api`, `flashcard-api`, `study-api`, `dashboard-api`,
  `profile-api`, `marketplace-api`.
- **Endpoints:** decks (`/api/decks…`), cards (`/api/flashcards…`), study (`/api/study…`),
  dashboard (`/api/dashboard/stats`), marketplace (`/api/marketplace…`), profile (`/api/profile…`).
- **DB tables:** `users`, `refresh_tokens`, `decks`, `flashcards`, `card_progress`, `study_sessions`,
  `purchases`, `subscriptions`, `marketplace_reviews`.
- **SM-2:** `calculateSM2({ easeFactor, interval, repetitions }, rating)` from `@versado/algorithms`
  (1=Again, 2=Hard, 3=Good, 4=Easy) — candidate engine for the bible's spaced-review hooks.
- **Schedule:** `scheduleReview` (`@versado/algorithms`) gives both the interval shown on a rating button and the one
  the server stores. A card is due when its date has passed, whatever its status (`apps/api/src/lib/due-cards.ts`);
  the dashboard, the deck stats and the queue all count with it.
- **Ratings:** live and synced ratings take one path, `applyReview` (`apps/api/src/services/review.service.ts`):
  version lock plus a `reviewId`, so a rating sent twice counts once. Clients never write schedule fields.
- **Practice (`/study/:deckId?mode=practice`):** rehearses cards that are not due; never changes a date.
- **Study screen:** `StudySessionPage` + `components/study/`. Space/Enter turns the card only when no control has the
  focus, 1–4 rate, M marks as mastered; swipes are shortcuts for the same ratings.
- Favorites: `favoriteDeckIds: string[]` in user preferences.

## Environment

```
# apps/api/.env
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/versado
JWT_SECRET=<min 32 chars>
WEB_URL=http://localhost:5173
NODE_ENV=development
```

## Version Control

- **GitHub Flow:** `main` always deployable; branches `feat/`, `fix/`, `chore/`, `docs/`, `refactor/`,
  `test/`, `ci/` in lowercase kebab-case.
- **Squash merge only**; PR title becomes the commit on `main`; head branches auto-delete.
- **PR title (Conventional Commits, CI-enforced):** `<type>(<scope>): <description>`, subject lowercase.
  Types: `feat`, `fix`, `perf`, `docs`, `chore`, `refactor`, `test`, `style`, `ci`.
  Scopes: `api`, `web`, `core`, `ui`, `algorithms`, `auth`, `storage`, `sync`, `validation`, `e2e`,
  `deps`, `ci`, `main`.
- **Semver:** `feat` → minor, `fix`/`perf` → patch, others none, `feat!`/`BREAKING CHANGE:` → major.
- **release-please** manages versions, changelog, tags (`versado-vX.Y.Z`); workspace versions stay in sync.
- **Branch protection (`main`):** PR required; checks: Type Check, Unit Tests, API Integration Tests,
  Component Tests, E2E Tests, Validate PR Title; up to date before merge; conversations resolved.
