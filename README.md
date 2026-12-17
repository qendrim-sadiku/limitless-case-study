# Image Commenting Case Study

This is my take on the image-commenting task: a small review workspace built with
Next.js, React, Liveblocks, and TypeScript. You can leave feedback on an exact
point, move around the artwork without losing that point, and see another
reviewer working at the same time.

The optional product-thinking exercise is complete in [RESPONSE.md](RESPONSE.md).
For a plain-language explanation of the implementation, see
[CODE_WALKTHROUGH.md](CODE_WALKTHROUGH.md).

## What it does

- Add a comment by clicking a point on the artwork. A press that moves less
  than 4px is a click; anything more is a pan, so dragging never creates a
  comment. The **Comment** button is still there as an explicit way in.
- Store anchors as normalized image coordinates so they remain correct across
  viewport sizes, zoom levels, and pan positions.
- Open threads to the right by default and inward to the left for anchors in the
  rightmost 30% of the image. When zoomed in, the pin's on-screen position also
  counts: a card that would not fit on its side of the visible canvas opens on
  the other side, and pins near the bottom open their card upwards.
- Pan with pointer drag (the artwork follows the pointer 1:1) and zoom from 50%
  to 250% with the buttons (around the image centre, so the artwork never
  shifts sideways) or Ctrl/Cmd + wheel and trackpad pinch (around the cursor).
  At least 80px of the image always stays in view, and the browser remembers
  each review's last canvas view after a refresh.
- Synchronize new comments and edits between connected clients with Liveblocks.
- Show each connected reviewer’s live, named cursor on the same image detail.
- Switch between named demo reviewers to verify attribution and ownership.
- Edit or delete an existing comment through an ownership-checked server endpoint.
- Match each author, pin, avatar, and open card with a stable identifying color.
- Detect clipped comment text from its rendered size and offer Show more/less.
- Cancel placement with Escape, right-click, or a click outside the artwork.
- Prevent empty comments and show useful loading, connection, image, operation,
  and configuration error states.
- Adapt the workspace and controls to desktop and mobile-sized viewports.
- Verify the coordinate logic with Vitest and complete browser workflows with
  Playwright.

## Screenshots

Pins on the artwork, each in its author's colour, with another reviewer's live
cursor:

![Canvas with comment pins](docs/screenshots/1-canvas-with-pins.png)

A thread near the right edge of the image opens inwards:

![Open comment thread](docs/screenshots/2-open-thread.png)

Clicking the artwork opens the new-comment box at that spot:

![New comment composer](docs/screenshots/3-new-comment.png)

Zoomed to 150% and panned, the pins stay on the same details:

![Zoomed and panned canvas](docs/screenshots/4-zoomed-and-panned.png)

## Tech stack

- Next.js 16 App Router and React 19
- TypeScript
- Liveblocks realtime comments and presence infrastructure
- Lucide icons
- Vitest for unit tests
- Playwright for Chromium end-to-end tests
- Prettier for formatting checks

## Run locally

### Requirements

- Node.js 20.9 or newer
- npm
- A free [Liveblocks](https://liveblocks.io/) project and secret key

### Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the environment template:

   ```bash
   cp .env.example .env.local
   ```

   On PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

3. Add the project secret from the Liveblocks API Keys page:

   ```dotenv
   LIVEBLOCKS_SECRET_KEY=sk_your_key_here
   ```

   `.env.local` is ignored by Git. Never commit this key.

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000).

## How to use it

1. Choose a name from **Reviewing as** to select a demo reviewer.
2. Click a point inside the artwork (or select **Comment** first, then click).
3. Enter feedback and select **Post comment**.
4. Drag the artwork to pan. Use the bottom controls or Ctrl/Cmd + wheel to zoom,
   and the percentage button to reset the view.
   Pan and zoom are remembered in this browser for each review room.
5. Select a pin to open its compact thread. **Edit** and **Delete** appear only
   for feedback created by the selected reviewer.

Add `?reviewId=your-review-name` to the URL to create or reopen an isolated
review room. Without it, the app uses the `default` review room.

## Tests and quality checks

Install Playwright's pinned Chromium build once:

```bash
npx playwright install chromium
```

Run the automated checks:

```bash
npm test              # Vitest unit tests
npm run test:e2e      # Playwright browser tests
npm run typecheck     # TypeScript
npm run format:check  # Prettier verification
npm run build         # Production build
```

There is no ESLint setup: Next.js 16 removed `next lint`, and adding a new lint
configuration late would mostly add churn. Strict TypeScript, Prettier, Vitest
and Playwright are the quality checks for this project.

The Playwright suite starts the app on port `3100`, uses a unique Liveblocks room
for each test, and covers:

- responsive rendering and connection readiness;
- placement cancellation and outside-image rejection;
- zoom limits, pan, viewport reset, and restoration after a reload;
- empty-comment validation and left/right thread placement;
- anchor geometry after zooming and panning;
- comment editing, deletion, and server persistence; and
- realtime comments, live cursor presence, and attribution between two named
  reviewers.

The end-to-end suite requires `.env.local` and network access to Liveblocks.
Failure traces, screenshots, and videos are retained under ignored test-output
directories.

### A bug Playwright caught

My first edit implementation looked right in the open card, but the changed text
wasn't always saved in Liveblocks. Playwright found it by opening a second page,
where the old text was still visible. It also caught a later version where the
floating card could close before Edit or Delete finished.

I fixed that by keeping the controls inside the card and sending both operations
through `/api/comments`. The route checks the room and owner and keeps the secret
key on the server. The edit still appears immediately, but the test now waits for
the request and checks the result in another client. If saving fails, the editor
reopens with the user's text instead of pretending the change worked.

## Architecture and decisions

### Coordinate model

Comment metadata stores `x` and `y` in the range `0..1`, relative to the
transformed image rectangle:

```text
normalizedX = (pointerX - imageLeft) / imageWidth
normalizedY = (pointerY - imageTop) / imageHeight
```

Rendering projects each normalized anchor into an unscaled viewport overlay:

```text
screenX = viewportCenterX + panX + (x - 0.5) * imageWidth * zoom
screenY = viewportCenterY + panY + (y - 0.5) * imageHeight * zoom
```

The artwork can therefore transform independently while pins remain native-size
UI elements. This avoids scaling and counter-scaling raster avatars, which would
make them look soft or pixelated, while preserving their exact image anchors.

The coordinate conversion, the flip rules, zooming around a point, pan limits
and the click-vs-drag threshold live in `src/canvas.ts`, separate from React, so
the difficult geometry is covered by fast unit tests.

### Click to comment vs drag to pan

Both happen on the same element, so the canvas waits until the pointer is
released to decide. If it moved less than 4px it was a click, and the anchor is
taken from the release point. If a thread was open when the press started, the
click only closes that thread, the same way design tools behave.

### Thread placement

The brief's rule comes first: anchors in the right 30% of the image open
inwards. Then `getThreadPlacement` checks the pin's position on screen: if the
card does not fit on that side of the visible canvas but fits on the other, it
flips, and near the bottom edge it grows upwards. That matters when zoomed in,
where a pin in the middle of the image can sit right at the edge of the screen.

### Zoom and pan

Zooming keeps one point fixed: the image centre for the buttons, the cursor for
Ctrl/Cmd + wheel. The new pan is `focus - (focus - pan) * nextZoom / zoom`; with
the image centre as the focus that leaves the pan unchanged. Pan is clamped so at
least 80px of the image stays visible. While dragging, pointer moves are
coalesced into one update per animation frame, and the view is saved to local
storage after a short pause rather than on every move. This logic lives in
`useCanvasViewport`, which also saves the view per review room.

### Realtime rooms and authentication

Rooms use `limitless:case-study:<reviewId>`. The auth handler validates the
requested prefix and grants access only to that exact room. **Reviewing as** lets
the demo authenticate as one of the sample users, so two separate browser
sessions can visibly collaborate as different people.

In a production product, this explicit demo selector and cookie would be replaced
with the application's signed-in account and authorization rules.

### Why I added live cursors

Live cursors weren't required. I added them because the brief compared the app to
Figma, and named cursors answer two useful questions without another menu: who is
here, and where are they looking?

It also connects to my Part A answer. If the customer is unavailable, one thing I
do is look at comparable products and ask why a familiar pattern works. Here I
adapted that idea to Liveblocks Presence and image-relative coordinates. I added
it only after commenting, anchoring, pan, and zoom were working.

### Comment creation and editing

The new-comment form is controlled locally for immediate validation, then calls
Liveblocks' `useCreateThread` hook. Liveblocks remains the source of truth for
thread data and realtime updates.

Edits go through `/api/comments`, which keeps the secret key on the server,
validates the room and identifiers, and verifies that the selected reviewer
created the comment. A short bounded retry handles the brief interval in which
an optimistically created thread has not yet reached the Liveblocks REST API.

### State boundaries

- Pan, zoom, placement, and open/edit UI state are local React state because they
  are personal viewport concerns. Pan and zoom are also saved in local storage by
  room ID, so a refresh restores the reviewer's view without syncing it to anyone
  else.
- Thread content and anchor metadata are Liveblocks state because collaborators
  must share them.
- Live cursor coordinates use Liveblocks Presence. The last canvas position stays
  visible while the reviewer is connected and is removed when their tab closes or
  disconnects. Extra connections using the same identity are filtered so users
  never see their own cursor.
- Pure geometry is framework-independent and unit tested.

## Error handling

- A missing or rejected Liveblocks secret shows a clear "key missing" or
  "authentication failed" screen with what to fix. The auth callback tells
  Liveblocks to stop retrying on 401/403 instead of spinning forever, while
  temporary failures still retry with back-off.
- The page error boundary offers a retry for connection/configuration failures.
- Connection status distinguishes connecting, live, reconnecting, and offline.
- Image and comment-operation failures use accessible `role="alert"` messages.
  If the artwork fails to load, commenting is paused until it does.
- Empty comments cannot be submitted, and new comments and edits share a 2,000
  character limit; failed edits remain open with an inline message so the
  user's text is not lost.
- Long comments are clamped to three lines with accessible Show more/Show less
  controls.

## Project structure

```text
e2e/canvas.spec.ts                 Playwright workflow coverage
public/campaign-review.svg         Local review artwork
src/app/api/comments/route.ts      Validated server-side edits
src/app/api/liveblocks-auth/       Exact-room Liveblocks authorization
src/components/                    Canvas, placement, thread, and loading UI
src/canvas.ts                      Pure anchor, placement, zoom and pan rules
src/useCanvasViewport.ts           Pan/zoom state, limits and persistence
src/canvas.test.ts                 Vitest unit coverage
src/user-colors.ts                 Stable colors for authors and live cursors
RESPONSE.md                        Part A product-thinking response
```

## Tradeoffs

- Authentication is intentionally a reviewer selector, not a complete login
  system. It makes multi-user attribution testable while the room and ownership
  checks demonstrate where real authorization belongs.
- The task focuses on one image and first-level anchored feedback. Replies,
  attachments, moderation, and room administration are outside this case study.
- Playwright creates isolated remote test rooms rather than deleting shared data,
  avoiding destructive cleanup during concurrent test runs.

## Known limitations and what I'd add next

This is a case-study version. If I were building it as a full feature, I would
add:

- **Keyboard access for new comments.** Placing a comment needs a mouse or
  touch click; there is no keyboard-only way to choose a spot yet.
- **Pinch zoom on phones.** Touch devices can pan and use the zoom buttons, but
  two-finger pinch zoom isn't supported (Ctrl/Cmd + wheel zoom works on desktop).
- **Replies and resolving.** Threads hold a single comment. Replies, resolving
  threads and reactions are turned off.
- **Real sign-in and permissions.** The "Reviewing as" picker is a demo. A real
  product needs accounts and roles (who can comment, edit or delete).
- **Mentions and notifications.** The comment box is plain text, so there are no
  @mentions, and nobody is notified about new feedback.
- **More than one image.** The app reviews one built-in image. Uploading images,
  several pages or versions of a design would come next.
- **Lots of comments.** Every pin is rendered at once. With hundreds of
  comments I would cluster nearby pins and only render what is on screen.
- **Tests in CI.** The unit and Playwright tests run locally. In a real project
  they would run on every pull request, with a separate Liveblocks test key.

## AI usage

I used **OpenAI Codex** throughout the case study. It helped me inspect the
starter, work through the coordinate model, write React/TypeScript/CSS, and add
Vitest and Playwright coverage. I reviewed the output myself and kept changing it
when the result worked technically but did not feel right to use.

I also used **Claude (Claude Code)** to review the Codex-built project against
the brief and then to implement its recommendations on a separate
`claude-recommendations` branch: plain click-to-comment, screen-aware thread
placement, cursor zoom, pan limits and the missing-key screen. I compare the two
in [AI-COMPARISON.md](AI-COMPARISON.md).

Something that came up during that work: a new bottom-edge test failed
because focusing the composer scrolled the clipped canvas by about 60px, which
moved the artwork away from its pins. Rather than adjusting the test, the fix
was to stop the scroll at the source (`overflow: clip` on the canvas and
focusing with `preventScroll`).

### What Claude got wrong

Claude's first pan/zoom change made the zoom buttons zoom around the middle of
the screen instead of the image, so once the image was panned it jumped sideways
on every click. Panning also felt sluggish and didn't keep up with the mouse. I
caught this by testing it by hand; Claude's own review and tests had missed it,
because its tests only checked the pan values in the transform string and not
what the image actually did on screen.

The fix: the buttons zoom around the image centre again (cursor zoom stays for
Ctrl/Cmd + wheel), pointer moves are batched into one update per animation frame,
and the saved view is written after a short pause instead of on every move. I
added Playwright tests that measure the artwork on screen: a 200px drag must
move it 200px (±5), zoom clicks must keep its centre within 1px while pins stay
on their anchors, and a drag must never create a comment. Playwright runs now
also have per-test and global timeouts so a stuck run fails quickly.

### What Codex got wrong

Codex reported comment editing as fixed because the current card showed the new
text. It wasn't actually persisted: Playwright opened a second browser and still
saw the old value. I moved edit and delete through an ownership-checked server
route and changed the test to verify the saved result in another client.

### Where I had to step in

The tests helped with behaviour, but they could not decide whether the interface
actually looked good. I changed several AI suggestions after checking them
myself:

- Mobile cards could leave the viewport, collide with their pin, waste text width,
  or use cramped and inconsistent action states.
- One attempted overlap fix hid every other pin. It solved the screenshot but made
  the product worse, so I kept all pins visible and moved only an overlapping pin
  underneath the open card.
- The first live-cursor test used separate virtual mice and passed, but a real
  three-window test with one physical mouse showed only the last cursor. I kept
  each connected reviewer’s last canvas position and added a regression test that
  switches between three browser windows.

Before the final push I ran type checking, formatting, unit tests, all Playwright
tests, and a production build. I also checked the main flows myself on desktop
and mobile.

## Attribution

This project started from the official
[Liveblocks Next.js canvas comments example](https://github.com/liveblocks/liveblocks/tree/main/examples/nextjs-comments-canvas)
and was adapted for the case-study requirements.
