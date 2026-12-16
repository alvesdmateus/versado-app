# Play Store listing

Everything the Versado listing on Google Play needs, one folder per listing language: `en-US/` (default) and
`pt-BR/`. These files are the canonical copy: edit them here, then paste or upload them to the Play Console,
so the repo and the store never drift apart.

| File | Play Console slot | Spec |
|---|---|---|
| `*/title.txt` | Main store listing → App name | ≤ 30 characters |
| `*/short-description.txt` | Main store listing → Short description | ≤ 80 characters |
| `*/full-description.txt` | Main store listing → Full description | ≤ 4,000 characters |
| `../store_icon.png` | Main store listing → App icon | 512 × 512, 32-bit PNG with alpha, ≤ 1 MB, full square (Google rounds it) |
| `*/feature-graphic.png` | Main store listing → Feature graphic | 1024 × 500, 24-bit PNG, no alpha |
| `*/phone-1.png` … `phone-5.png` | Main store listing → Phone screenshots, in this order | 1080 × 1920 (9:16), 24-bit PNG, no alpha, ≤ 8 MB |
| `*/tablet-7-1.png` … `tablet-7-5.png` | Main store listing → 7-inch tablet screenshots | 1440 × 2560 (9:16), 24-bit PNG, no alpha |
| `*/tablet-10-1.png` … `tablet-10-5.png` | Main store listing → 10-inch tablet screenshots | 1800 × 3200 (9:16), 24-bit PNG, no alpha |
| `*/chromebook-1.png` … `chromebook-5.png` | Main store listing → Chromebook screenshots | 2560 × 1440 (16:9), 24-bit PNG, no alpha |
| `release-notes.txt` | Testing release → Release notes (paste the whole file) | ≤ 500 characters per language |
| `store-settings.md` | Store settings, and alt text for each image | Category, tags, contact details |

Specs checked on 2026-12-16 against Google's pages on
[preview assets](https://support.google.com/googleplay/android-developer/answer/9866151),
[metadata](https://support.google.com/googleplay/android-developer/answer/9898842),
[store settings](https://support.google.com/googleplay/android-developer/answer/9859673) and
[release notes](https://support.google.com/googleplay/android-developer/answer/9859348).
In the Play Console, add Portuguese under **Main store listing → Manage translations**.

## The five screenshots

| # | Screen | English headline | Portuguese headline |
|---|---|---|---|
| 1 | Learn hub, Mathematics in progress | Learn by doing, one track at a time | Aprenda fazendo, uma trilha por vez |
| 2 | Explore, mid-drag (Moving the vertex) | Move it. Watch it change. | Mexa. Veja mudar. |
| 3 | Prediction gate (Update from the old value, Python) | Predict before you peek | Preveja antes de ver |
| 4 | Formalization (The square of a sum) | The formula comes last | A fórmula vem por último |
| 5 | Review, a due check (Multiplying is area) | Reviews arrive right on time | Revisões na hora certa |

The tablet and Chromebook sets show the same five screens in the same order, without headlines.

Lessons are written in English first, so the Portuguese screenshots show Portuguese menus around English lesson
text, and the Portuguese description says so. Capture them again once lessons are translated.

## Ori and the board

Ori, the paper swallow, acts out each headline: waves hello, pulls a band, hides his eyes, presents the four pieces,
returns with a note. Behind him runs one long peg board. The five phone screenshots are windows onto it, so a band
leaves one picture and enters the next: upload them in order.

- **Painted:** the poses in `source/ori/`, made with GPT 6.3 Astra from the onboarding character. Keep the same bird
  (blue folded wings, cream face and belly, orange beak, forked tail) when asking for another pose.
- **Drawn in code:** pegs, bands, text, and where Ori stands or bites, in `source/art.js`. A new pose needs its size,
  foot line and beak tip added to `ORI` there.
- **Never painted:** the app itself. Every screen is a real capture.
- The pictures show Ori beside the app, never inside it. Publish this set once a Play build includes Ori, or treat him as
  decoration until then.

Two of Google's recommendations shape the frames: no device frames (they date quickly), so the app is a plain card; and
no added text on large screens, because the Play home page can cut it off.

## Rules for this copy

- Describe only what the testing build contains. Chapters are listed by name, so update both descriptions and
  `release-notes.txt` when a chapter is published. A draft chapter is not mentioned.
- No prices, plans or upgrades in text or images: the Play build hides payments.
- No "best", "new", "free", "top", "download now" or similar words; Google's metadata policy rejects them in graphics and titles.
- No claim of offline lessons: lessons need a connection.

## Regenerating

Sources are in `source/`: `feature.html`, `phone.html` and `large.html` are the frames (the copy for both languages is
inside the first two), `shots/<device>/` holds the app screens, `ori/` the poses, and the logo masters are in `apps/web/brand/`. Headlines load Figtree from Google
Fonts, so rendering needs a connection.

Only the copy, a frame or the logo changed:

```bash
node versado-android/store-listing/source/render.mjs           # graphics, screenshots and store icon
node versado-android/store-listing/source/render.mjs --icons   # also the PWA and Android launcher icons
```

The app changed, so the screens need new captures:

1. Create an empty database (never the shared `versado` one), then run `bun run db:migrate` and
   `bun run db:seed-learning` in `apps/api` with `DATABASE_URL` pointing to it.
2. Start the API and web app against it. The scripts expect ports 3111 and 5191; set `DATABASE_URL`, `API_URL` and
   `WEB_URL` to use others.
3. Run `node versado-android/store-listing/source/capture.mjs`, then `render.mjs`.

`capture.mjs` signs in as a fictional demo learner (`demo-account.mjs`), sets how far that learner has got, and
photographs the real screens in the light theme at each size in its `DEVICES` table. Name devices to capture only
those, for example `capture.mjs tablet-10`. Both scripts use Playwright's Chromium; set
`CHROME` to the path of another Chromium to use that instead.
