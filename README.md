# Image Commenting Case Study

A realtime image-review workspace built with Next.js, React, Liveblocks, and
TypeScript. Reviewers can place feedback at an exact point on an image, pan and
zoom the canvas, see changes from other tabs in realtime, and edit their own
comments.

The optional product-thinking exercise is complete in [RESPONSE.md](RESPONSE.md).

## Features

- Add a comment by choosing a point directly on the artwork.
- Store anchors as normalized image coordinates so they remain correct across
  viewport sizes, zoom levels, and pan positions.
- Open threads to the right by default and inward to the left for anchors in the
  rightmost 30% of the image.
- Pan with pointer drag and zoom from 50% to 250%, with a one-click reset.
- Synchronize new comments and edits between connected clients with Liveblocks.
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

1. Select **Comment**.
2. Click a point inside the artwork.
3. Enter feedback and select **Post comment**.
4. Drag the artwork to pan. Use the bottom controls to zoom or reset the view.
5. Select a pin to open its compact thread. Use **Edit** or **Delete** for
   feedback created by the demo user.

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
- zoom limits, pan, and viewport reset;
- empty-comment validation and left/right thread placement;
- anchor geometry after zooming and panning;
- comment editing, deletion, and server persistence; and
- realtime synchronization between two browser pages.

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
requested prefix and grants access only to that exact room. The case study uses
one stable demo identity so reconnects and duplicate development requests do not
change the current user.

In a production product, the stable demo identity would be replaced with the
application's authenticated account and authorization rules. The edit endpoint
would also use that session rather than the known demo user.

### Comment creation and editing

The new-comment form is controlled locally for immediate validation, then calls
Liveblocks' `useCreateThread` hook. Liveblocks remains the source of truth for
thread data and realtime updates.

Edits go through `/api/comments`, which keeps the secret key on the server,
validates the room and identifiers, and verifies that the demo user created the
comment. A short bounded retry handles the brief interval in which an
optimistically created thread has not yet reached the Liveblocks REST API.

### State boundaries

- Pan, zoom, placement, and open/edit UI state are local React state because they
  are personal viewport concerns.
- Thread content and anchor metadata are Liveblocks state because collaborators
  must share them.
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
RESPONSE.md                        Part A product-thinking response
```

## Tradeoffs

- Authentication is intentionally a stable demo user, not a complete login
  system. The room and ownership checks still demonstrate where authorization
  belongs.
- The task focuses on one image and first-level anchored feedback. Replies,
  attachments, moderation, and room administration are outside this case study.
- Playwright creates isolated remote test rooms rather than deleting shared data,
  avoiding destructive cleanup during concurrent test runs.

## AI usage

I used **OpenAI Codex** to analyze the starter, plan and review the implementation,
write React/TypeScript and CSS, and create the Vitest and Playwright coverage. I
kept the decisions explainable and verified every change with type checking,
formatting, unit tests, and browser tests.

Playwright caught several problems that a visual happy-path check missed: the
starter composer could remain disabled during connection startup; an edit could
look successful without being persisted; Edit/Delete pointer events could close
the popover before completing; a canvas transition could interfere with panning;
and narrow cards could clip long comments without offering Show more. The final
tests delay the PATCH request to verify immediate edit feedback, open a second
browser page to verify persistence and deletion, and check mobile bounds, anchor
geometry, author-color matching, and expanded text.

After the first working version, I made **21 explicit correction requests** during
manual review. Several messages repeated the same unresolved problem, so the main
themes were: mobile cards touching or leaving the viewport; cards overlapping pins
or avatars; Edit/Delete not completing or failing to reset after closing; author
and “edited” labels being truncated; long text being clipped, indented, or leaving
half-empty lines; missing Show more behavior; inconsistent spacing, typography,
hover states, and confirmation buttons; and raster avatars becoming soft while
zooming. I changed the responsive projection and collision spacing, measured
rendered overflow instead of guessing from character count, allowed unusually long
tokens and the editor to use the full card width, unified all action states, and
moved pins into an unscaled overlay so avatars remain sharp.

The most important distinction was between automated and human review. Playwright
caught functional regressions such as an edit that appeared locally but was not
persisted in a second browser, pointer-event failures, and a canvas transition that
interfered with panning. My screenshot review caught the CSS and interaction-quality
problems that were technically functional but visually poor. One important AI
mistake was optimizing for compactness too aggressively; repeated visual review
showed that “inside the viewport” was not enough if the card still felt cramped,
detached from its pin, or inconsistent with the other controls.

## Attribution

This project started from the official
[Liveblocks Next.js canvas comments example](https://github.com/liveblocks/liveblocks/tree/main/examples/nextjs-comments-canvas)
and was adapted for the case-study requirements.
