# Codex vs Claude

I built this case study with one AI and then deliberately set a second one
against it, to see what each would catch and where each would go wrong.

## The setup

- **Codex** helped me build everything on `main`: the canvas, anchored
  comments, pan and zoom, editing, live cursors, tests and docs.
- **Claude (Claude Code)** then reviewed `main` against the brief without
  changing anything, gave me a PASS / MISSING / RISKY checklist, and afterwards
  implemented its own recommendations on a separate `claude-recommendations`
  branch.
- I planned to have Codex do the same on a `codex-recommendations` branch for
  comparison. At the time of writing that branch doesn't exist, so this file
  only compares Claude's review and branch with the Codex-built `main`.

## What Claude flagged in the Codex version

| Area               | Codex on `main`                                                                        | Claude's finding                                                              |
| ------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Adding a comment   | Press **Comment**, then click the artwork                                              | The brief says "click anywhere on the image"; the extra mode wasn't explained |
| Missing key        | Auth returned 403, but the client kept retrying, so the page sat on "Opening…" forever | Needed a clear "key missing / authentication failed" screen                   |
| Thread flip        | Fixed rule: anchors in the right 30% of the image open left                            | Ignores the screen when zoomed in, and nothing handles the bottom edge        |
| Image load failure | Showed an "Artwork unavailable" message                                                | You could still start a comment on the blank image                            |
| Comment length     | Edits were capped at 2,000 characters                                                  | New comments had no limit                                                     |
| Re-renders         | Every pan move and every remote cursor update re-rendered the canvas and all threads   | Pins weren't memoised, and `handlePanStart` was recreated on every move       |
| New thread opening | A thread opened if it was created less than 100ms ago                                  | Fragile: depends on clocks and timing                                         |
| Users API          | `Number(...) ?? 0`                                                                     | `??` never catches `NaN`, so unknown ids came back without a name             |
| Zoom and pan       | Buttons zoom around the image centre; no wheel or pinch zoom; pan unbounded            | Image could be dragged completely off screen; no cursor zoom                  |
| Lint               | No ESLint and no lint script                                                           | Either add one or say which checks are used                                   |
| AI usage           | README listed Codex only                                                               | Should list every tool used                                                   |

## Where they agreed

Claude rated these parts of the Codex work as already good, and didn't change
them in substance:

- Anchors stored as normalized `0..1` image coordinates, projected into an
  unscaled overlay, so pins stay sharp and attached at every zoom level.
- The geometry kept in `src/canvas.ts` as pure functions with unit tests.
- The state split: pan, zoom and UI state local; threads in Liveblocks; cursors
  in Presence.
- Empty-comment validation, the image `onError` fallback, the error boundary
  and the Live / Reconnecting / Offline badge.
- Edit and delete through an ownership-checked server route.
- Secrets: `.env*` ignored, only `.env.example` committed, no key anywhere in
  the history.
- `RESPONSE.md` answering all three Part A questions.

## What Claude's branch improved

| Change                                                                                                                          | Commit    |
| ------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Pure helpers for screen-aware placement, zoom around a point, pan clamp, clicks                                                 | `879bedc` |
| Missing or rejected key shows a clear screen instead of loading forever                                                         | `117b56d` |
| One shared 2,000 character limit; users API rejects unknown ids                                                                 | `fe3914d` |
| Viewport hook and a separate cursors component (presence no longer re-renders threads)                                          | `32af890` |
| Plain click to comment (drag still pans), bottom-edge and screen-aware flip, memoised threads, comments paused on image failure | `3837e33` |
| Docs for the new behaviour, plus Claude in AI usage                                                                             | `de3810b` |

It also found a real bug while testing its own work: focusing the new-comment
box could scroll the clipped canvas by about 60px and move the artwork away
from its pins. It fixed that at the source (`overflow: clip` and
`preventScroll`) rather than loosening the test.

## Where Claude got it wrong

- **Pan and zoom.** Its first version made the zoom buttons zoom around the
  middle of the screen, so a panned image jumped sideways on every click, and
  panning felt sluggish. I caught it by trying it myself; its tests only
  checked the numbers in the transform string. Fixed in `9137712` (buttons zoom
  around the image centre again, pan updates batched per animation frame, the
  saved view written after a short pause) with on-screen regression tests in
  `fd543df`.
- **Playwright runs.** While chasing flaky two-tab sync tests it ran the suite
  many times back to back, and the config had no global timeout, so from the
  outside it looked stuck. It capped the workers (`feddbbd`) and added per-test
  and global timeouts (`acd5178`).

## My verdict

Codex was good at building: it got the hard parts (anchoring through zoom and
pan, multi-user editing) working and well tested. Claude was better as a
reviewer: it read the brief literally and found the gaps I had stopped seeing,
like the extra Comment mode, the endless loading screen and the small leftovers.
But it made a UX regression of its own that its tests didn't catch, which is
the same lesson as with Codex: tests that check internal values aren't enough,
and I still need to use the thing myself.

What I'd keep: Codex's core design, and Claude's review checklist,
click-to-comment, the key-missing screen and screen-aware placement, together
with the on-screen pan and zoom tests.
