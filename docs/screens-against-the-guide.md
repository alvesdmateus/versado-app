# The other screens against the identity guide

VI 7.3, 28 December 2026. The lessons, Learn, Course and Chapter were brought in line earlier; this is everything around them: landing, sign-in, first run, flashcards, shared decks, study history, statistics, Profile and Fluent.
Measured in the running app with the real API at 320, 360, 768 and 1440 px, light and dark, in all five languages, and looked at on a phone screen.

## Already right

- Type is Figtree everywhere; JetBrains Mono appears only on quantities.
- The page margin is 20 px on every screen reached from the menu.
- Titles are 800, actions 600, surfaces are ground, panel and seam, and the main action is one ink button.
- Every control is 44 px, text has enough contrast, nothing is cut or runs off the side, except the points below.

## Differences found and fixed

| Screen | Difference | Now |
|---|---|---|
| Landing, first run | The mark was 24 px beside the name; the guide says 32 px in navigation | The shared `Signature`. Beside a Back button on the narrowest phones the tile stands alone |
| Shared decks, Discover | Sixteen filled "Get" buttons on one screen | Outlined; a screen keeps one ink action |
| Discover | At 320 px the row of decks snapped back, so a button reached by keyboard was off the screen | The rows scroll freely |
| Register | The terms row was 42 px tall on wide screens | 44 px or more |
| Profile | The title was smaller and lighter than on the other tabs | The same title |

## Differences left, because they need a decision

| Screen | Difference | Why it is left |
|---|---|---|
| Fluent, Profile's Fluent card | A blue gradient surface with Ori wearing a crown; the guide keeps surfaces quiet | It is already live since the Fluent checkout (#186) |
| Learn, flashcards | Due counts are blue; the guide says ink | Already an open question |
| Profile | "Theme Color" and "Card Theme" offer colours the guide does not have; the first one changes nothing | Already an open question |
| Sign-in, Profile, errors | English titles use capitals on every word ("Welcome Back"); the guide writes "Make a prediction" | Wording is yours. About 240 texts, English only |
| "Page not found" | "Oops! This page has wandered off." is chattier than the guide's voice | Wording is yours |
| `/onboarding/flashcards` | 24 px margins and 11 px text | No link leads there any more |

`e2e/tests/account-screens.spec.ts` keeps the measured points true in English and German.
