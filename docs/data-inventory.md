# User data inventory

What Versado stores about a person, where it goes, and what deleting the account does to it. Read from
the code on 2026-12-16 (`apps/api/src/db/schema.ts`, routes, services, `apps/web`). The privacy policy
(`apps/web/src/i18n/locales/*/legal.json`) and the Play Console Data safety form both build on this file:
update them together.

## Database (Neon PostgreSQL)

Deletion runs in `apps/api/src/services/profile-service.ts`. "Cascade" means the foreign key removes the
row with the user; "explicit" means the service deletes it. No migration was needed.

| Table | What it holds about a user | On deletion |
| --- | --- | --- |
| `users` | email, bcrypt password hash, Google account ID, display name, avatar (URL or inline image), email-verified flag, tier, Stripe customer ID, Stripe Connect ID (never written), AI use count, terms acceptance date, created/updated dates | explicit |
| `users.preferences` | theme, colour, daily goal, reminder times, card order, push/haptic/sound switches, favourite decks, language, active tracks | with `users` |
| `module_progress` | lesson stage, prediction attempts and hits, completion, review schedule, and when each lesson was last worked on (picks the lesson "Continue" opens) | cascade |
| `funnel_events` | only with consent: `sign_up` (email or Google), `track_selected`, `lesson_started`, `prediction_committed`, `lesson_completed`, `review_done`, with course or lesson ID, right or wrong, device time, app version | cascade |
| `refresh_tokens`, `password_reset_tokens`, `email_verification_tokens` | SHA-256 token hashes and dates | cascade |
| `decks` | decks the user owns, including published ones: name, description, tags, cover image URL | explicit (the key is `SET NULL`) |
| `flashcards` | card text and where it came from (the AI prompt field exists but is never written) | cascade from `decks` |
| `card_progress` | SM-2 state per card | cascade |
| `study_sessions` | dates; per answer: card, rating, time, response time, whether it was practice | explicit (the key is `SET NULL`) |
| `exam_sessions` | answers, score, time | cascade |
| `purchases` | decks added from the marketplace, as buyer or seller. Prices are always 0: paid decks are rejected by the API | explicit, both sides |
| `subscriptions` | Stripe subscription and price IDs, status, period dates | explicit |
| `marketplace_reviews` | rating and comment | explicit; the rating of each reviewed deck is recalculated |
| `follows`, `user_blocks` | people and tags followed, people blocked, in both directions | cascade |
| `push_subscriptions` | push endpoint and keys per device | cascade |
| `reports` | reports the user made | cascade |
| `reports` (about the user, their decks or reviews) | target ID and free text | explicit (`target_id` is plain text) |

`learning_tracks`, `learning_chapters` and `learning_modules` are course content, with no user data.

`visitor_counts` holds one total per UTC day for each of `sample_started`, `sample_finished` and
`sample_signup_opened`: visitors without an account in the public sample lesson. The browser sends the step's name
to `POST /visits` without cookies. There is no row, time, IP address or ID for a visit, so there is nothing to delete.
Read it with query 4 of `apps/api/src/db/funnel-report.sql`.

What stays, on purpose:

- **Copies of published decks.** Adding a deck clones it, so others keep their cards. Nothing in the copy
  names the author; the card `source` holds only the deleted deck's ID.
- **Other users' `favoriteDeckIds`** may keep the ID of a deleted deck.
- **`purchaseCount`** on other people's decks is a total and is not reduced.

`apps/api/src/__tests__/account-deletion.test.ts` reads the foreign keys from the live schema, so a new
table that references `users` fails the test until it is covered. It also searches every table for the
user's ID and email after deletion.

**Images:** there is no file storage. An avatar is a URL or an inline image inside `users`; covers are URLs.

## Server memory

Rate-limit counters hold IP addresses, user IDs and addresses typed into the deletion form (up to 1 hour).
Failed sign-ins are counted by email and IP address for 15 minutes after the last one, or until a restart. Nothing is written to disk.

## Outside services

| Service | What it receives | When | On deletion |
| --- | --- | --- | --- |
| Neon | everything above | always | live rows go at once; history lasts up to the plan's restore window (30 days at most) |
| Render | API traffic, IP addresses, request log (method, path, status), error logs | always | logs expire under Render's policy |
| Vercel | page requests, IP addresses | always | logs expire under Vercel's policy |
| Google sign-in | redirect; returns account ID, name, email, whether Google verified it, picture. Tokens are not stored | if chosen | nothing to revoke; the user can remove Versado in their Google account |
| Google Fonts | IP address, browser type | every page load (`index.html`) | not linked to an account |
| Push services (Google FCM for Chrome and Android) | encrypted notification, endpoint | if reminders are on | endpoint deleted here and unsubscribed on the device used |
| Stripe | email, user ID, card and payment details entered in Stripe's own form | if subscribing | customer deleted, which cancels subscriptions at once; Stripe keeps past transactions |
| Stripe script | IP address, browser signals, possible cookies | every page load (`pricing-table.js` in `index.html`) | not linked to an account |
| Resend | email address and message, sent from `no-reply@versado.live` | verification, password reset, deletion link | delivery logs expire under Resend's policy |
| Gmail (Google) | what people write to the privacy address in `apps/web/src/lib/legal.ts` | if they write | stays in the inbox until removed by hand |
| OpenAI (`gpt-4o-mini`) | the topic or text typed for AI cards, with no user ID | if used | not linked to an account |
| Cloudflare Turnstile | IP address, browser signals | sign-up and password reset, if a key is configured | not linked to an account |
| Sentry, EU region, from the web app | error class, scrubbed message, code positions, screen path with IDs replaced, time, app version. The connection shows the IP address and browser type; the SDK sends `infer_ip: never` | after a crash, only with consent | no account in the report, so it cannot be found or deleted with the account; expires after 30 days |
| Sentry, EU region, from the API | the same fields, with the endpoint path | server errors (5xx), without asking: they carry no account, request, header or body | expires after 30 days |

### Signing in with Google

Google sign-in links to an existing account with the same email. If that account never verified its email, the
link removes its password hash and ends its open sessions and emailed links, since whoever registered it may not
own the address. A verified account keeps them. An address that Google reports as unverified is refused.

### Crash reports and usage events

- Off until `VITE_SENTRY_DSN`, `VITE_FUNNEL_EVENTS` (web) and `SENTRY_DSN` (API) are set. On 2026-12-16 the
  live site has none of the web ones, and no Turnstile key. The policy says "off unless the app has asked you and you
  agreed", which holds before and after they are switched on; it must be live first.
- The learner is asked once in the app and can change the answer in Profile. No answer counts as no. Until the
  answer, events and crashes wait in memory only; agreeing sends those of the current visit too, refusing drops them.
- Switching off stops new events. Stored ones stay until the account is deleted.
- Message scrubbing (`packages/validation/src/telemetry.ts`) removes emails, tokens, UUIDs, quoted text, long
  numbers and database values. It works on patterns, so an unquoted name in an error message would get through.
- The policy states two facts set in Sentry, not in code: EU storage (chosen once, when the organization is
  created) and 30 days (the free Developer plan; paid plans keep errors for 90). Change the text if they change.

## On the device

| Where | What | On deletion |
| --- | --- | --- |
| Cookie (HTTP-only, 7 days) | refresh token | its row is deleted, so it stops working; cleared on sign-out |
| Cookie `oauth_state` (10 minutes) | random value during Google sign-in | expires |
| IndexedDB `versado` | decks, cards, progress and changes not yet sent, such as ratings given offline (paid tier) | cleared on the device used to delete |
| Cache `api-cache` | deck, study and dashboard answers, up to 1 day | cleared on the device used to delete |
| localStorage `versado*` | dashboard stats, onboarding flags, session count, unfinished sign-out, account ID during the first run | cleared on the device used to delete. Sign-out clears only the dashboard stats and its own mark |
| localStorage `versado:practice:<user ID>` | per unfinished lesson: how many practice items are done | removed when the lesson is finished; cleared on the device used to delete, not on sign-out |
| sessionStorage `versado:reloaded-releases` | app versions this tab already reloaded by itself to fetch missing files | not personal; ends with the tab |
| sessionStorage `versado:twa-session` | whether the page was opened by the Android app | not personal; ends with the tab |
| localStorage `versado:telemetry-consent` | the answer about sharing | cleared on sign-out and on deletion; waiting events are dropped, not sent |
| localStorage `theme`, `i18nextLng` | theme and language | kept |

A lesson answer that could not be saved waits in memory only and goes out with the next save. Closing the page drops it.

Other devices keep their offline copies and flags until the app's data is cleared there.

## Deletion paths

- **In the app:** Profile → Delete Account → `DELETE /api/profile`.
- **On the web, signed out:** `/delete-account` → `POST /account-deletion/request` emails a link valid for
  1 hour → `POST /account-deletion/confirm`. The answer is the same whether or not the address is
  registered. Limits: 5 requests per IP per 10 minutes, 3 per address per hour, 10 confirmations per IP per minute.
- **By email**, for people who lost access to their address. A person has to check ownership.

Stripe runs first. If it cannot cancel, nothing is deleted and the user is told to try again.

## Draft answers for the Data safety form

Collected: name, email, user IDs, photos (optional avatar), purchase history (subscription), app interactions
(learning progress), other user-generated content (decks, reviews, reports). Processed but not stored with
the account: IP address. Not collected: location, contacts, messages, health, audio, files, device
advertising ID. Encrypted in transit: yes. Deletion request: yes, `https://versado.live/delete-account`.
Once the variables above are set, add, both optional and for analytics: crash logs (not linked to the account)
and app interactions from `funnel_events` (linked). Sentry works for us, so this is not "sharing".
