# Code walkthrough

These are my notes for the live walkthrough. I wrote them so I can explain the
decisions in my own words instead of only pointing at files.

## The short version

This is a collaborative image-review canvas. When someone clicks the image, I save
that point as a percentage of the image rather than a screen pixel. That one choice
is what keeps a pin attached when the screen size, pan, or zoom changes.

Liveblocks owns the shared comments and realtime updates. React handles personal
interface details such as zoom, pan, the open editor, and delete confirmation.
The current pan and zoom are also saved in local storage, so refreshing the same
review returns the reviewer to the canvas position they left.
Edits and deletes go through a server route, which keeps the Liveblocks secret out
of the browser and checks ownership before changing anything. Liveblocks Presence
carries the temporary collaborator cursors.

The optional product response is in `RESPONSE.md`. Unit tests cover the coordinate
rules, and Playwright covers the real browser workflows, including two connected
pages.

## How the main flow works

1. `page.tsx` creates a room such as `limitless:case-study:default` and renders the
   canvas inside Liveblocks suspense and an error boundary.
2. `Providers.tsx` points the client at `/api/liveblocks-auth` and supplies user
   lookup functions.
3. The auth route validates the selected demo reviewer and grants that identity
   write access only to the requested case-study room.
4. A plain click on the artwork (pointer moved less than 4px) opens the
   composer at that point; a longer drag pans instead. Selecting **Comment**
   first does the same through an explicit placement mode. Either way the click
   is accepted only when it is inside the artwork.
5. The click is converted to normalized `x` and `y` values. Submitting the form
   creates a Liveblocks thread with those coordinates in its metadata.
6. `CommentsCanvas` receives the shared threads and projects every saved anchor
   into the current viewport. `AnchoredThread` renders the pin and comment card.
7. Liveblocks broadcasts a created, edited, or deleted thread to other clients in
   the same room.
8. Pointer movement publishes an image-relative Presence coordinate, which other
   clients render with that reviewer’s name and color.

## The hardest part: keeping a pin attached

Saving `clientX` and `clientY` would be wrong because those pixels describe only
one browser size and one canvas position. Instead, `getImageAnchor` in
`src/canvas.ts` stores a position from `0` to `1`:

```text
x = (pointerX - imageLeft) / imageWidth
y = (pointerY - imageTop) / imageHeight
```

For example, `(0.25, 0.5)` always means one quarter across the image and halfway
down it.

When rendering, `projectImageAnchor` converts the saved value back to a screen
position:

```text
screenX = viewportCenterX + panX + (x - 0.5) * imageWidth * zoom
screenY = viewportCenterY + panY + (y - 0.5) * imageHeight * zoom
```

The image is centered, so subtracting `0.5` changes a normalized coordinate into
an offset from the image center. That offset is multiplied by the rendered image
size and zoom, then the viewport center and pan are added.

The pins are rendered in a separate, unscaled overlay. Their positions follow the
image transform, but the avatars themselves stay at normal size. Earlier, the pins
were children of the scaled image; the coordinates were correct, but raster
avatars became soft when zoomed. Separating position from visual scale fixed that.

`ResizeObserver` updates the calculation when either the artwork or viewport size
changes. This is what keeps the same model working on mobile.

## Left and right placement

`getThreadSide` opens a normal thread to the right. If its anchor is in the final
30% of the image, it opens to the left instead. This keeps the card moving inward
near the right edge rather than leaving the viewport.

`getThreadPlacement` then checks the pin's position on screen. When zoomed in, a
pin in the middle of the image can sit at the edge of the screen, so if the card
does not fit on the preferred side but fits on the other one, it flips. Near the
bottom of the canvas the card grows upwards (`align="end"`).

Mobile uses the same idea with a few extra layout classes for pins near either
edge. The card is kept inside the viewport and placed below the pin when necessary,
which avoids covering its own avatar.

## State management

I only put data in Liveblocks when another reviewer needs to see it: threads,
comments, authors, and anchor metadata. React keeps the temporary UI state:

- canvas `zoom` and `pan`;
- whether a comment is being placed;
- whether a card, editor, or confirmation is open;
- draft text and optimistic edited text;
- loading and operation errors.

That keeps me from copying Liveblocks data into a second global store.
`useThreads` updates the canvas when shared data changes, while `useMaxZIndex`
only works out which open thread belongs on top.

Pan and zoom are saved under the Liveblocks room ID. That keeps the view personal
to this browser and prevents one review's position from leaking into another. A
bad or outdated stored value falls back to the centered 100% view, and Reset saves
that centered view as the new preference.

## Live collaborator cursors

### Why I added them

The task didn't require live cursors, but the Figma comparison made them an obvious
idea to investigate. They show who is present and what they are looking at without
adding another panel. This also puts my Part A answer into practice: look at a
comparable product, understand why a pattern works, and adapt only the part that
fits. I added cursors after the required features were stable.

### How they work

Over the artwork, cursor Presence uses the same normalized image coordinates as
comment anchors. Raw screen pixels would point to the wrong place when two
reviewers have different screen sizes or zoom levels, so each receiver projects
that coordinate through their own pan and zoom. Over the surrounding canvas, the
cursor uses normalized viewport coordinates so it remains visible everywhere.
Presence is temporary rather than persisted. The last canvas position remains
visible while the reviewer is connected, which also lets several local browser
windows demonstrate separate cursors with one physical mouse. Unmount and
Liveblocks disconnection remove it when the tab closes. Connections with the same
user ID are filtered from rendering, so opening the same reviewer in another
browser does not make that person see their own cursor.

Pointer updates are batched through `requestAnimationFrame` before being sent. The
cursor has no pointer events, so it cannot block comments, panning, or controls.

## Creating, editing, and deleting comments

Creation uses Liveblocks' `useCreateThread`. The composer trims the text and keeps
the submit button disabled for an empty comment. Escape, right-click, and a click
outside the artwork cancel placement.

Editing and deleting use `/api/comments`. That route checks the room, thread, and
comment ID shapes, verifies that the comment belongs to the selected reviewer, and
performs the mutation with the server-only secret. It briefly retries a newly created
thread because the Liveblocks read API can take a moment to see a fresh write.

An edit is optimistic: after **Save**, the new text appears immediately while the
PATCH request runs. When Liveblocks sends the persisted value back, the temporary
text is cleared. If the request fails, the optimistic value is removed, the editor
reopens, and an error is shown. This gives immediate feedback without pretending a
failed request succeeded.

Delete uses an in-card confirmation rather than `window.confirm`. Closing the card
resets both editing and confirmation, so reopening it always returns to the normal
Edit/Delete actions.

## Long comments and author identity

The comment body is visually clamped. A `ResizeObserver` compares its scroll
height with its visible height; **Show more** appears only when text is actually
clipped. Tokens longer than 18 characters get aggressive wrapping so a URL-like or
unbroken value cannot push the card outside the screen.

Each user ID is hashed into a small color palette. The same accent is applied to
the pin, avatar outline, and open card, making the relationship visible without
storing a separate color in Liveblocks.

## Error handling

The app handles failures at the level where they happen:

- missing Liveblocks configuration is rejected by the auth and mutation routes;
- a room outside the case-study namespace is denied;
- suspense shows a loading state and the error boundary offers a retry;
- connection status shows Live, Connecting, Reconnecting, or Offline;
- image failure replaces the artwork with a useful message;
- empty comments cannot be submitted;
- failed edits restore the editor, and failed mutations show an error;
- malformed or unauthorized mutation requests receive a 400 or 404 response.

In a production app, the reviewer selector and demo cookie would be replaced by
real authentication. The server-side ownership boundary would stay the same.

## What each file is responsible for

- `src/app/page.tsx`: room selection, suspense, and the page-level error boundary.
- `src/app/Providers.tsx`: Liveblocks client setup and user resolution.
- `src/app/api/liveblocks-auth/route.ts`: server-side room authorization.
- `src/app/api/comments/route.ts`: validated, ownership-checked edit and delete.
- `src/app/api/users/*`: demo reviewer and mention lookup responses.
- `src/database.ts`: names used by the demo reviewer directory.
- `src/components/CommentsCanvas.tsx`: artwork, click-vs-drag handling, connection
  state, layout measurement, and projected thread positions.
- `src/useCanvasViewport.ts`: pan/zoom state, zooming around a point, pan limits,
  and per-room persistence.
- `src/components/CollaboratorCursors.tsx`: live cursors, kept separate so
  presence updates don't re-render the canvas and threads.
- `src/components/PlaceThreadButton.tsx`: placement state machine, draft composer,
  and thread creation.
- `src/components/AnchoredThread.tsx`: pin, card direction, edit/delete states,
  optimistic text, long-text behavior, and per-author colors.
- `src/canvas.ts`: pure coordinate conversion, placement, zoom, pan-limit and
  click-detection rules.
- `src/hooks.ts`: derives the highest thread z-index.
- `src/user-colors.ts`: assigns the same stable palette to author UI and cursors.
- `src/styles/globals.css`: responsive layout, transitions, and component states.
- `src/canvas.test.ts`: unit tests for bounds, normalized anchors, projection, the
  flip and bottom-edge rules, zoom around a point, pan limits and click detection.
- `e2e/canvas.spec.ts`: full browser and realtime regression coverage.
- `public/campaign-review.svg`: the review artwork.

## What the tests found

The most useful Playwright finding was an edit that looked correct in the current
card but never reached Liveblocks. A second browser still had the old text. The
final test waits for the PATCH response, checks the saved text in another page, and
delays the request on purpose to prove that the first page still updates right away.

Playwright also exposed pointer-event problems where Edit/Delete could close the
popover before the action ran, and a canvas transition that made panning unreliable.
The suite now checks placement cancellation, empty input, side flipping, zoom
limits, pan/reset and reload restoration, anchor geometry, mobile bounds, long
text, edit/delete, and two-page realtime creation and cursor Presence by two
named reviewers.

The first cursor test missed something very ordinary: every Playwright page had
its own virtual mouse, but I only have one real mouse when I test three windows.
Moving between windows cleared the previous cursor, so only the last reviewer was
left. I reproduced that manually, changed the behavior, and added a regression that
switches through three windows and expects both remote reviewers to stay visible.

Manual review caught the visual issues that assertions alone do not judge well:
cramped spacing, cards colliding with avatars, inconsistent action states, text
using too little width, and avatars becoming pixelated during zoom.

## Questions I expect in the walkthrough

**Why normalized coordinates?** They describe a point on the image independently
of screen size. Pixel coordinates would break after resize, zoom, or pan.

**Why keep pins outside the transformed image?** Their calculated position must
move with the image, but the avatar UI should not scale and lose sharpness.

**Why use a server endpoint for edit/delete?** It protects the secret key and puts
validation and ownership checks at a trusted boundary.

**Why optimistic editing?** The user sees the change immediately. The code still
reconciles with Liveblocks and rolls back to the editor on failure.

**Why no Redux or another global store?** Liveblocks already owns shared data, and
the remaining state is local to the canvas or one comment card.

**What would I improve next?** Add real authentication and multiple users, test
API handlers directly, support replies and resolved threads, add keyboard focus
management tests, and make the artwork configurable rather than fixed.

## A short live demo order

1. Create a comment near the right edge and point out that the card flips inward.
2. Pan and zoom, showing that the pin stays on the same image feature and remains
   sharp.
3. Open a second tab with the same `reviewId` and show realtime creation.
4. Move the pointer over the artwork and show the named cursor following the same
   image detail in the second tab, even after zooming there.
5. Edit in the first tab: the text changes immediately and then appears in the
   second tab.
6. Delete with the custom confirmation and show it disappear in both tabs.
7. Resize to mobile and show that the card stays inside the viewport and long text
   offers Show more/less.
