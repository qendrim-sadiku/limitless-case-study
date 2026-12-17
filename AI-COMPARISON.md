# Codex vs Claude

## What I did

Codex helped me build the app. Then I asked Claude to review it and make its
fixes on a separate branch (`claude-recommendations`). I tested both by hand,
and then merged Claude's branch into `main`.

## The 3 big things Claude found

1. Clicking the image didn't add a comment. You had to press **Comment** first.
2. With a missing Liveblocks key, the page loaded forever.
3. Comment cards could go off screen when zoomed in or near the bottom.

## Smaller fixes

- The image can no longer be dragged completely off screen.
- You can't comment on the image if it fails to load.
- New comments have the same 2,000-character limit as edits.
- Other people's cursors no longer re-render the whole canvas.
- A small bug in the users API is fixed.

## Side by side

| Area             | Codex                     | Claude                                        |
| ---------------- | ------------------------- | --------------------------------------------- |
| Adding a comment | Press Comment, then click | Just click (a drag still pans)                |
| Missing key      | Loads forever             | Clear "key missing" screen                    |
| Comment cards    | Fixed left/right rule     | Also stays on screen and opens up near bottom |
| Dragging         | No limit                  | Part of the image always stays visible        |
| Best at          | Building                  | Reviewing                                     |

## Where they agreed

These were already good in Codex's version: comments are saved as positions on
the image (0 to 1), the position maths has its own tests, empty comments are
blocked, a broken image shows a message, and the API key was never committed.

## Where Claude got it wrong

Claude's zoom change made the image jump when zooming, and dragging lagged.
I caught it by testing by hand; Claude's tests had missed it. Claude fixed it,
and Playwright tests now check that a 200px drag moves the image 200px and that
zooming keeps it steady.

## My takeaway

Codex was better at building, Claude was better at reviewing.
Neither replaces trying the app yourself.

Details are in the README and CODE_WALKTHROUGH.md.
