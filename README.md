# Image Commenting Case Study

I built this as a small collaborative image-review workspace using Next.js,
React, Liveblocks, and TypeScript. A reviewer can pin feedback to an exact point,
pan and zoom without losing that anchor, see other people working in real time,
and edit their own comments.

The optional product-thinking exercise is complete in [RESPONSE.md](RESPONSE.md).
For a plain-language explanation of the implementation, see
[CODE_WALKTHROUGH.md](CODE_WALKTHROUGH.md).

## Features

- Add a comment by choosing a point directly on the artwork.
- Store anchors as normalized image coordinates so they remain correct across
  viewport sizes, zoom levels, and pan positions.
- Open threads to the right by default and inward to the left for anchors in the
  rightmost 30% of the image.
- Pan with pointer drag and zoom from 50% to 250%, with a one-click reset. The
  browser remembers each review's last canvas view after a refresh.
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
2. Select **Comment**, then click a point inside the artwork.
3. Enter feedback and select **Post comment**.
4. Drag the artwork to pan. Use the bottom controls to zoom or reset the view.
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

### Edit/delete regression found by Playwright

The first edit implementation relied on Liveblocks UI permission state and
optimistic client updates. It could look edited locally even though the server
still contained the old text. A later version placed custom Edit/Delete controls
outside the floating thread; the controls overlapped the card and the popover
could close before their actions completed. Playwright caught both failures by
waiting for the actual PATCH/DELETE responses and checking a second browser page.

The final implementation keeps compact controls and the edit form inside the
person's comment card. Mutations go through `/api/comments`, which validates the
room and comment owner, keeps the secret key server-side, and briefly retries
newly created threads while Liveblocks becomes consistent. Tests verify the
persisted edit and realtime deletion in both clients. Saved text is rendered
optimistically in the open card, then reconciled with Liveblocks; a failed PATCH
restores the editor and reports the error. Playwright deliberately delays the
PATCH response to verify that the user sees the new text immediately.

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

The coordinate conversion and the 70% horizontal flip threshold live in
`src/canvas.ts`, separate from React, so the difficult geometry is covered by
fast unit tests.

### Realtime rooms and authentication

Rooms use `limitless:case-study:<reviewId>`. The auth handler validates the
requested prefix and grants access only to that exact room. **Reviewing as** lets
the demo authenticate as one of the sample users, so two separate browser
sessions can visibly collaborate as different people.

In a production product, this explicit demo selector and cookie would be replaced
with the application's signed-in account and authorization rules.

### Why I added live cursors

This wasn't in the required feature list. I added it because the brief compared
the app to Figma, and Figma's named cursors are a simple answer to two useful
questions: who else is here, and where are they looking?

It also gave me a chance to apply the Part A research idea instead of only writing
about it. When a customer isn't available, I look at comparable products for
patterns people already understand, then decide whether those patterns actually
fit. I adapted this one to Liveblocks Presence, the demo reviewer identities, and
image-relative coordinates. I only added it after the required commenting,
anchoring, pan, and zoom behavior was working.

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

- A missing Liveblocks secret returns a controlled auth error instead of failing
  during the production build.
- The page error boundary offers a retry for connection/configuration failures.
- Connection status distinguishes connecting, live, reconnecting, and offline.
- Image and comment-operation failures use accessible `role="alert"` messages.
- Empty comments cannot be submitted; failed edits remain open with an inline
  message so the user's text is not lost.
- Long comments are clamped to three lines with accessible Show more/Show less
  controls.

## Project structure

```text
e2e/canvas.spec.ts                 Playwright workflow coverage
public/campaign-review.svg         Local review artwork
src/app/api/comments/route.ts      Validated server-side edits
src/app/api/liveblocks-auth/       Exact-room Liveblocks authorization
src/components/                    Canvas, placement, thread, and loading UI
src/canvas.ts                      Pure anchor and alignment rules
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

## AI usage

I used **OpenAI Codex** to inspect the starter, talk through the architecture, help
write and refine the React/TypeScript/CSS, and build the Vitest and Playwright
tests. I didn't treat “the test passed” or “the fix is done” as the end of the
review. Some of the most useful work happened when I checked those claims.

### What Playwright caught first

The best example was comment editing. The card showed the new text, so it looked
finished, but Playwright opened a second browser and found that Liveblocks still
had the old value. That happened before I caught it myself. I moved edit and delete
through an ownership-checked server endpoint, kept the fast optimistic update in
the current card, and made the test confirm the saved result in another client.

### Where I had to step in

The browser tests were useful, but they couldn't judge whether the interface
actually felt right. My own review caught several changes that had been described
as fixed but still weren't good enough:

- Mobile cards could leave the viewport, collide with their pin, waste text width,
  or use cramped and inconsistent action states.
- One attempted overlap fix hid every other pin. It solved the screenshot but made
  the product worse, so I kept all pins visible and moved only an overlapping pin
  underneath the open card.
- The first live-cursor test used separate virtual mice and passed, but a real
  three-window test with one physical mouse showed only the last cursor. I kept
  each connected reviewer’s last canvas position and added a regression test that
  switches between three browser windows.

I finished by running type checking, formatting, unit tests, browser tests, and a
production build, then checking the main flows myself on desktop and mobile.

## Attribution

This project started from the official
[Liveblocks Next.js canvas comments example](https://github.com/liveblocks/liveblocks/tree/main/examples/nextjs-comments-canvas)
and was adapted for the case-study requirements.
