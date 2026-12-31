<div align="center">

<img src="apps/web/public/favicon.svg" width="80" height="80" alt="Versado logo" />

# Versado

**The formula comes last**

Move the idea, predict what it does, and only then read the formula. Short interactive lessons in maths, programming and electronics, plus flashcards with spaced repetition.

<br />

<a href="https://versado.live">
  <img src="https://img.shields.io/badge/%F0%9F%9A%80_Try_Versado_Live-3b82f6?style=for-the-badge&logoColor=white" alt="Try Versado Live" height="40" />
</a>

<br />
<br />

[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React_18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Hono](https://img.shields.io/badge/Hono-E36002?logo=hono&logoColor=white)](https://hono.dev/)
[![Bun](https://img.shields.io/badge/Bun-000000?logo=bun&logoColor=white)](https://bun.sh/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Drizzle](https://img.shields.io/badge/Drizzle_ORM-C5F74F?logo=drizzle&logoColor=black)](https://orm.drizzle.team/)
[![Playwright](https://img.shields.io/badge/Playwright-2EAD33?logo=playwright&logoColor=white)](https://playwright.dev/)

</div>

---

## What is Versado?

Versado teaches a subject through **short lessons you handle**. Every lesson has the same four steps: a shape moves, you change one or two things, you answer before the board does, and the symbols arrive last. The next day the idea comes back as a quick check. The design rules are in [`intuitive_interactive_learning.md`](intuitive_interactive_learning.md).

## Features

**Lessons**
- **Courses** — Mathematics, Programming (Python), Electronics and Artificial Intelligence, each a path of chapters and lessons
- **Prediction before the answer** — A miss is drawn on the board: the piece you left out, not just "wrong"
- **Practice that fades** — Watched, then helped, then alone
- **Spaced review** — Finished lessons come back as prediction checks, scheduled with SM-2 and mixed between topics

**Flashcards**
- **Study sessions** — Your own decks on the same SM-2 schedule, with history and statistics
- **AI card generation** — Describe a topic and get cards to edit
- **Shared decks** — Find decks from other learners and copy them into yours
- **Push notifications** — A reminder when cards are due

**App Experience**
- **Progressive Web App** — Install on your phone, tablet, or desktop — works like a native app
- **Offline Support** — Study anywhere without an internet connection, changes sync when you're back online
- **Dark Mode** — Automatic system preference detection with manual toggle
- **Google OAuth + Email Auth** — Quick sign-in with Google, or classic email/password with email verification

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | React 18, React Router v7, Tailwind CSS v4, Vite |
| **Backend** | Hono, Drizzle ORM, Bun runtime |
| **Database** | PostgreSQL with JSONB |
| **Auth** | JWT with refresh token rotation, Google OAuth, bcrypt |
| **Payments** | Stripe (subscriptions + marketplace purchases) |
| **Email** | Resend (transactional emails) |
| **Testing** | Bun test runner, Playwright E2E |
| **Deployment** | Vercel (web), Render (API), Neon (database) |

## Supported Browsers

| Browser | Oldest version |
|---------|----------------|
| Chrome, Edge and other Chromium browsers | 111 |
| Safari, and every browser on iPhone and iPad | 16.4 |
| Firefox | 128 |

The Android app opens in the phone's browser, so the same versions apply. It installs on Android 7 and later; Android 7 can
update Chrome up to version 119, and Android 8 and 9 up to 138.

Older browsers get a message, in the learner's language, that links to the update. They can continue anyway. The versions are the
build target in `apps/web/supported-browsers.ts`; the check and the message are in `apps/web/index.html`.

## Architecture

The project is a **Bun monorepo** with shared packages — the frontend and backend share validation schemas, auth types, and domain models, keeping business logic consistent across the entire stack.

```
versado/
├── apps/
│   ├── web/              # React PWA (Vite + React Router v7)
│   └── api/              # Hono REST API (Bun + Drizzle)
├── packages/
│   ├── core/             # Domain entities, repositories, services
│   ├── ui/               # Shared React components + design tokens
│   ├── algorithms/       # SM-2 spaced repetition engine
│   ├── validation/       # Zod schemas (shared client & server)
│   ├── auth/             # Auth types + constants
│   ├── storage/          # IndexedDB adapters (offline)
│   └── sync/             # Offline sync engine
└── e2e/                  # Playwright end-to-end tests
```

## License

MIT

