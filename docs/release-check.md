# Release check: The square of a sum

The identity guide asks five questions before a lesson joins the course (page 16), and VI 6.1 asks for proof. The pilot lesson was checked on 28 December 2026.
Everything marked "automatic" runs with the browser tests, so a later change that breaks it fails there.

## The five questions

| Question | Result | Evidence |
|---|---|---|
| **Course.** Can I recognise the next object without reading the lesson title? | Pass | The course's cover shows the lesson's own picture. Automatic: `release-check.spec.ts` |
| **Chapter.** Can I tell what I finished and what opens next without colour? | Pass | Each row says Complete, Current or Locked in words, and pegs differ in shape. Automatic |
| **Lesson.** Can I move one variable and see its effect without looking away? | Pass | Explore starts with b alone; control, board and prompt share one view on a 320 × 640 phone. Automatic |
| **Feedback.** Does the board explain the mistake before the formula appears? | Pass | Answering 13 draws two dashed strips marked "6 missing"; no formula is on screen. Automatic |
| **Review.** Can I answer from memory before any hint or solution appears? | Pass | The check opens with the question, the sides and the choices; no area, sum or formula. Automatic |

"Recognise" is a person's judgement: the tests prove the picture is there and is the right one, not that people know it. Ask a tester.

## The same lesson with less

| Without | Result | Evidence |
|---|---|---|
| Sound files | Pass | Every file blocked: each step is still told in words. Automatic, in German, French, Portuguese and Spanish |
| Movement | Pass | Still frames to step through. Automatic: also `motion-setting.spec.ts` |
| Ori | Pass | Hidden in Profile, nothing else changes. Automatic |
| Dragging | Pass | The whole lesson by keyboard. Automatic |
| Colour | Pass | Misses are dashed and numbered, choices are marked, states are words. Automatic for the words; colours compared by eye |
| Sight | Partly checked | The board says its sides and areas, a miss says how far off it was, the new prompt is announced, and each text says which language it is in (fixed by this check: the page always said English). Automatic for the text. **No real screen reader was used** |

## Sizes

320, 390, 768 and 1440 px and a phone on its side, light and dark, with text at 200%: `every-screen.spec.ts`. Every published prediction on phones, tablets and folded screens: `screen-shapes.spec.ts`, `short-phone.spec.ts`.

## Still needs a person

- A real Android phone: touch, TalkBack, a slow connection.
- An iPhone or iPad with VoiceOver.
- One tester's answer to the first question above.

The 3D lessons (VI 5.1 and 5.2) have their own checks and do not hold Algebra back.
