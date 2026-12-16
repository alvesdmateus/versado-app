# Production runbook

Web on Vercel (`versado.live`), API on Render (`api.versado.live`), database on Neon.
Figures and plan terms below were checked on 15 December 2026.

## How a deploy works

Merging to `main` deploys the API. The container runs `start:prod`:

1. `src/db/prepare.ts` checks the environment variables, applies migrations, adds missing
   starter decks and updates the learning content. With nothing to change it only reads.
2. `src/index.ts` starts the server.

If step 1 fails, the server does not start and Render keeps the previous deploy. The log names
the variable or the migration that failed. A good boot ends with:

```
Learning content: 44 published lessons in place, 0 rows written
Database ready in <n> ms
```

## Health endpoints

| Endpoint | Touches the database | Use |
|---|---|---|
| `/health` | No | Render's health check, and the 5-minute uptime monitor |
| `/health/ready` | Yes, at most once every 30 s | Checking a deploy by hand, or an hourly monitor |

`/health/ready` answers `{"status":"ok","database":"up","publishedLessons":44}`, or 503 with
`"database":"down"`. Keep it out of `healthCheckPath`: Render restarts an instance that fails for
60 s, which does not repair a database and cuts off everyone.

Do not poll `/health/ready` every 5 minutes on Neon's Free plan. Neon sleeps after 5 idle minutes,
so that would keep it awake all day (see "Neon compute" below).

## Before the closed test: dashboard steps

### 1. Keep the API awake

Decision for the closed test (December 2026): stay on Render's Free plan and keep the service awake
with the uptime monitor. A Free service sleeps after 15 minutes without traffic, and waking it took
24 s. One request to `/health` every 5 minutes prevents that.

1. Uptime monitor (for example UptimeRobot, whose free plan has 5-minute checks and allows commercial
   use): HTTP monitor on `https://api.versado.live/health`, every 5 minutes, alert by email.
2. A second one on `https://versado.live`, every 5 minutes.
3. If the form allows a 60-minute interval, a third one on `https://api.versado.live/health/ready`.
4. Send a test alert and check that it arrives.
5. Render > Notifications: keep failure emails on (failed deploy, unhealthy service).
6. After 20 minutes without using the app, run this. It must print less than 3 (seconds):

```
curl -s -o /dev/null -w "%{time_total}\n" https://api.versado.live/health
```

What to watch on the Free plan:

- **Hours:** a 31-day month uses 744 of the workspace's 750 free hours. Stop any other free service,
  and look at the hours used once a week. When they run out, Render suspends every free web service
  until the next month.
- **Restarts:** Render may restart a free service at any time, so a rare slow start is still possible.
- **Email sign-in is slow:** checking a password takes an estimated 3 to 4 s on 0.1 CPU, and about a minute
  if 20 people do it at the same time. Invite testers in small groups, or suggest Google sign-in.

If any of these gets in the way, move to the $7/month plan (under 1 CPU, 512 MB, never sleeps): change
it in Render > Settings, and set `plan: 0.5c-512mb` in `render.yaml` so a Blueprint sync does not undo
it. Merging that line may itself change the plan and start the charge.

### 2. Neon compute: do this before turning on the monitor

An API that never sleeps also keeps its reminder job running. With the VAPID keys set, that job
queries the database every 60 s, so Neon never sleeps either. At Neon's smallest size (0.25 CU)
that is 6 CU-hours a day: the Free plan's 100 CU-hours run out after about 17 days, and Neon then
suspends the database until the next billing period.

1. Render > Environment: are `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` set?
2. If they are, either remove both until the test ends (this turns off flashcard push reminders), or
   move Neon to Launch (about $19/month for 0.25 CU running non-stop, at $0.106 per CU-hour).
3. Neon > the project > Usage: note the CU-hours used, and look again after two days.

### 3. Neon backups

1. Neon > Settings > Postgres > History window. Free keeps 6 hours (up to 1 GB of changes);
   Launch keeps up to 7 days.
2. Take the one manual snapshot the Free plan allows just before testers join.
3. Restoring: select the branch > Backup & Restore > Restore from history. **It overwrites the
   branch.** Neon first saves the old state as a branch named `<branch>_old_<timestamp>`.

With 6 hours, a problem found the next morning cannot be undone except from the snapshot.

### 4. Environment variables

Set on Render > Environment. The server refuses to start in production without the required ones.

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL`, `JWT_SECRET` | Yes | `JWT_SECRET`: 32+ random characters. Changing it makes everyone's access token invalid |
| `WEB_URL`, `API_URL` | Yes | `https://versado.live`, `https://api.versado.live` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Yes | Google Cloud must list `https://api.versado.live/auth/google/callback` |
| `RESEND_API_KEY`, `STRIPE_SECRET_KEY` | Yes | Account emails; the Stripe client crashes the server without a key |
| `EMAIL_FROM` | No | Without it, emails reach only the Resend account owner; see step 5 |
| `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRODUCT_ID_FLUENT` | No | Payments |
| `OPENAI_API_KEY` | No | AI card generation |
| `TURNSTILE_SECRET_KEY` | No | If set here, Vercel needs `VITE_TURNSTILE_SITE_KEY` too, or sign-up fails |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | No | Push reminders; read step 2 first |
| `SENTRY_DSN` | No | API crash reports. Set it only once the privacy policy names Sentry |

Render ignores `sync: false` entries for a service that already exists, so a variable added to
`render.yaml` must also be typed in the dashboard.

### 5. Resend: emails do not reach testers yet

Until `EMAIL_FROM` is set, mail is sent from `onboarding@resend.dev`, which Resend only delivers to
the address that owns the Resend account. Password resets and email verification therefore fail for everyone else.

1. Resend > Domains: add `versado.live` and create the DNS records it shows.
2. Render > Environment: set `EMAIL_FROM` to an address on that domain, such as
   `Versado <noreply@versado.live>`.
3. Ask for a password reset on an account with another address and check that it arrives.

The free plan sends 100 emails a day.

## Rate limits

Set in `apps/api/src/middleware/rate-limit.ts` (`RATE_LIMITS`), per minute.

| Limit | Per minute | Why |
|---|---|---|
| API, per IP | 1200 | 20 testers on one Wi-Fi need about 540 at worst |
| API, per account | 200 | One learner needs about 27 |
| Session (`/auth/me`, `/refresh`, `/logout`), per IP | 240 | 2 per app open |
| Other auth, per IP | 120 | Google sign-in takes 2 |
| Login, password reset, email verification, per IP | 30 | See the lockout below |
| Sign-up, per IP | 20 | Everyone joining in the same minute |
| Emails (forgotten password, resend verification), per IP | 10 | Protects the 100 a day |

Measured in a browser on a production build, with two published courses: opening the app 7 API calls,
a course 4, a chapter 4, a lesson 7 (plus 1 per missed prediction), back to the chapter 5. That is 27,
plus 2 auth calls. Each new published course adds 1 to opening the app.
A learner who shares usage sends up to 5 more calls (`/api/events`) in a first lesson.

**Lockout:** 5 wrong passwords stop that address from trying that account for 15 minutes. The owner can
still sign in from elsewhere. 50 wrong passwords from all addresses together lock the account for everyone.

Counters live in memory: they reset on a deploy and are not shared between instances.

**After the deploy, check that limits count.** Run this three times within a minute. The number must
go down each time; before this change it stayed at 29:

```
curl -s -D - -o /dev/null https://api.versado.live/auth/google | grep -i ratelimit-remaining
```

Then search the Render log for `CF-Connecting-IP is missing`. If it appears, Render is not passing on the
trusted address and a caller can get around the IP limits with a forged header.

## When something is down

1. `/health` fails: Render > Logs. Look for `Cannot start:` (a variable) or
   `Database preparation failed:` (Neon or a migration).
2. `/health` works but `/health/ready` gives 503: Neon > is the project suspended or out of CU-hours?
3. A bad deploy: Render > Deploys > roll back to the previous one. Migrations are not rolled back.
