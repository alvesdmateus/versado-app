---
version: 1
slug: "src-pages-landingpage-tsx"
primary_target: "src/pages/LandingPage.tsx"
related_targets: ["src/pages/SampleLessonPage.tsx"]
---

## Scope

The two pages a visitor without an account can open: the landing page (`/`, signed out only) and the sample lesson (`/try/square-of-a-sum`), which is the real Lesson player with nothing saved. Mode: Persuade for the landing page; the sample lesson keeps the Lesson player's own rules.

Audience: adults who once memorised a formula and never saw why it works, arriving from an article or a Show HN link, and Android users who open the app signed out. Job: play with the board, start the lesson. Second job, always in reach: sign in. Proof: the product itself (real boards). Constraints: no user numbers, testimonials, outcome claims or prices; five languages; lesson content is in English; the Play Store app opens `/`.

## Direction contract

THESIS: The page is a peg board you can already use. It refuses the category default of a claim beside a screenshot: the hero's picture answers the visitor's hand before they press anything.

OWN-WORLD: Geoboard & Bands unchanged: frosted ground, graphite ink, 1px seams, Figtree 800, colour only on boards and in the symbols that match them. The hero's lattice continues the board's own pegs, at the board's own pitch, to the edge of the screen.

STORY: The visitor sees a square come apart into four pieces, slides its two sides, and is asked for something they cannot yet say. They play the lesson. Further down: how every lesson runs, with the formula still blank at the end, then three courses shown by their real boards.

FIRST VIEWPORT: 56px header (wordmark left, Sign in right) over a seam. Desktop: left 5/12 holds the line "The formula comes last." at 60px or so, one support line and the primary action; right 7/12 is the plane, bleeding to the right edge, with the board centred and its two sliders on a strip below. Phone: line, plane edge to edge, sliders, action, inside one 390 x 844 screen.

FORM: Working instrument as hero, code-led. Precisely specified by the request, so no concept round. seed:702492aff2e0cd98 (rolled after the build, during its finish review, and not used: the task already named the playable board as the main element). Signature interaction: the square pulls apart once on arrival, snaps together, and every slider step resizes three of its four pieces.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
