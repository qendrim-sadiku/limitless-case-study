import { randomUUID } from "node:crypto";
import { expect, Page, test } from "@playwright/test";

function reviewUrl() {
  return `/?reviewId=e2e-${randomUUID()}`;
}

async function openReview(page: Page, url = reviewUrl()) {
  await page.goto(url);
  await expect(
    page.getByRole("heading", { name: "Campaign direction" })
  ).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("Live", { exact: true })).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole("button", { name: "Add a comment" })).toBeEnabled(
    {
      timeout: 15_000,
    }
  );
  return url;
}

async function placeDraft(page: Page, x: number, y: number) {
  await page.getByRole("button", { name: "Add a comment" }).click();
  await expect(page.getByText(/Click the artwork to place/)).toBeVisible();

  const artwork = page.getByTestId("artwork");
  const bounds = await artwork.boundingBox();
  expect(bounds).not.toBeNull();

  await page.mouse.click(
    bounds!.x + bounds!.width * x,
    bounds!.y + bounds!.height * y
  );
  await expect(
    page.getByRole("textbox", { name: "New comment" })
  ).toBeVisible();
}

async function createComment(
  page: Page,
  options: { text: string; x?: number; y?: number }
) {
  const { text, x = 0.4, y = 0.4 } = options;
  await placeDraft(page, x, y);
  await page.getByRole("textbox", { name: "New comment" }).fill(text);
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByText(text, { exact: true })).toBeVisible({
    timeout: 15_000,
  });
}

async function relativeAnchorPosition(page: Page) {
  const artwork = await page.getByTestId("artwork").boundingBox();
  const anchor = await page.getByTestId("comment-anchor").boundingBox();
  expect(artwork).not.toBeNull();
  expect(anchor).not.toBeNull();

  return {
    x: (anchor!.x + anchor!.width / 2 - artwork!.x) / artwork!.width,
    y: (anchor!.y + anchor!.height / 2 - artwork!.y) / artwork!.height,
  };
}

async function relativeCollaboratorCursorPosition(page: Page) {
  const artwork = await page.getByTestId("artwork").boundingBox();
  const viewport = await page
    .getByLabel("Collaborative image canvas")
    .boundingBox();
  const position = await page
    .getByTestId("collaborator-cursor")
    .evaluate((node) => ({
      x: Number.parseFloat((node as HTMLElement).style.left),
      y: Number.parseFloat((node as HTMLElement).style.top),
    }));
  expect(artwork).not.toBeNull();
  expect(viewport).not.toBeNull();

  return {
    x: (viewport!.x + position.x - artwork!.x) / artwork!.width,
    y: (viewport!.y + position.y - artwork!.y) / artwork!.height,
  };
}

test("loads a responsive collaborative workspace", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openReview(page);

  await expect(
    page.getByRole("img", { name: "Campaign artwork reading Move with intent" })
  ).toBeVisible();
  await expect(page.getByLabel("Canvas zoom controls")).toBeVisible();
  await expect(
    page.getByText("Click the artwork to leave feedback")
  ).toBeHidden();
  await expect(page.getByText("Reviewing as", { exact: true })).toBeVisible();
  const reviewerControl = await page
    .locator(".demo-user-switcher")
    .boundingBox();
  expect(reviewerControl).not.toBeNull();
  expect(reviewerControl!.x).toBeGreaterThanOrEqual(0);
  expect(reviewerControl!.x + reviewerControl!.width).toBeLessThanOrEqual(390);

  const liveStatus = await page.locator(".connection-status").boundingBox();
  const liveDot = await page.locator(".connection-status span").boundingBox();
  expect(liveStatus).not.toBeNull();
  expect(liveDot).not.toBeNull();
  expect(
    Math.abs(
      liveStatus!.x + liveStatus!.width / 2 - (liveDot!.x + liveDot!.width / 2)
    )
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(
      liveStatus!.y +
        liveStatus!.height / 2 -
        (liveDot!.y + liveDot!.height / 2)
    )
  ).toBeLessThanOrEqual(1);

  const viewport = await page
    .getByLabel("Collaborative image canvas")
    .boundingBox();
  expect(viewport?.width).toBeLessThanOrEqual(390);

  await placeDraft(page, 0.85, 0.4);
  const composer = await page.locator(".new-comment-composer").boundingBox();
  expect(composer).not.toBeNull();
  expect(composer!.x).toBeGreaterThanOrEqual(8);
  expect(composer!.x + composer!.width).toBeLessThanOrEqual(382);
  const longComment =
    "Mobile review feedback " + "unbrokenfeedbacktoken".repeat(8);
  await page.getByRole("textbox", { name: "New comment" }).fill(longComment);
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByRole("button", { name: "Show more" })).toBeVisible();
  await expect(page.locator(".review-comment-body")).toHaveClass(
    /break-long-token/
  );
  await page.getByRole("button", { name: "Show more" }).click();
  await expect(page.getByRole("button", { name: "Show less" })).toBeVisible();
  const thread = await page.locator(".review-thread").boundingBox();
  const anchor = await page.getByTestId("comment-anchor").boundingBox();
  expect(thread).not.toBeNull();
  expect(anchor).not.toBeNull();
  expect(thread!.x).toBeGreaterThanOrEqual(8);
  expect(thread!.x + thread!.width).toBeLessThanOrEqual(382);
  expect(thread!.y).toBeGreaterThanOrEqual(anchor!.y + anchor!.height + 8);

  const commentAccent = await page
    .locator(".review-comment")
    .evaluate((node) =>
      getComputedStyle(node).getPropertyValue("--comment-accent").trim()
    );
  const pinAccent = await page
    .getByTestId("comment-anchor")
    .evaluate((node) =>
      getComputedStyle(node).getPropertyValue("--comment-accent").trim()
    );
  expect(commentAccent).not.toBe("");
  expect(commentAccent).toBe(pinAccent);
  await expect(
    page.locator(".lb-comment-author", { hasText: "Charlie Layne" })
  ).toBeVisible();
  expect(
    Number(
      await page
        .locator(".review-thread")
        .evaluate((node) => getComputedStyle(node).zIndex)
    )
  ).toBeGreaterThan(100);
  expect(
    await page
      .locator(".lb-comment-content")
      .evaluate((node) => getComputedStyle(node).paddingInlineStart.trim())
  ).toBe("0px");
});

test("cancels placement with Escape or an outside click", async ({ page }) => {
  await openReview(page);
  const instruction = page.getByText(/Click the artwork to place/);

  await page.getByRole("button", { name: "Add a comment" }).click();
  await expect(instruction).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(instruction).toBeHidden();

  await page.getByRole("button", { name: "Add a comment" }).click();
  await page.mouse.click(10, 100);
  await expect(instruction).toBeHidden();
  await expect(page.getByRole("textbox", { name: "New comment" })).toHaveCount(
    0
  );
});

test("zooms, clamps limits, pans, and resets the canvas", async ({ page }) => {
  await openReview(page);
  const artwork = page.getByTestId("artwork");
  const reset = page.getByRole("button", { name: "Reset canvas view" });
  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  const zoomOut = page.getByRole("button", { name: "Zoom out" });

  await zoomIn.click();
  await expect(reset).toHaveText("125%");
  for (let index = 0; index < 5; index += 1) {
    await zoomIn.click();
  }
  await expect(reset).toHaveText("250%");
  await expect(zoomIn).toBeDisabled();

  await reset.click();
  await expect(reset).toHaveText("100%");

  const initialTransform = await artwork.getAttribute("style");
  const bounds = await artwork.boundingBox();
  expect(bounds).not.toBeNull();
  const start = {
    x: bounds!.x + bounds!.width * 0.25,
    y: bounds!.y + bounds!.height * 0.75,
  };

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 90, start.y + 55, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() => artwork.getAttribute("style"))
    .not.toBe(initialTransform);

  await reset.click();
  await expect(artwork).toHaveAttribute("style", /0px.*0px.*scale\(1\)/);

  for (let index = 0; index < 2; index += 1) {
    await zoomOut.click();
  }
  await expect(reset).toHaveText("50%");
  await expect(zoomOut).toBeDisabled();
});

test("restores the last canvas view after a reload", async ({ page }) => {
  const url = await openReview(page);
  const reviewId = new URL(url, "http://localhost").searchParams.get(
    "reviewId"
  );
  const storageKey = `limitless:canvas-viewport:limitless:case-study:${reviewId}`;
  const artwork = page.getByTestId("artwork");
  const reset = page.getByRole("button", { name: "Reset canvas view" });

  await page.getByRole("button", { name: "Zoom in" }).click();
  const bounds = await artwork.boundingBox();
  expect(bounds).not.toBeNull();
  const start = {
    x: bounds!.x + bounds!.width * 0.5,
    y: bounds!.y + bounds!.height * 0.5,
  };

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 80, start.y + 45, { steps: 5 });
  await page.mouse.up();

  await expect
    .poll(() =>
      page.evaluate((key) => window.localStorage.getItem(key), storageKey)
    )
    .toBe(JSON.stringify({ pan: { x: 80, y: 45 }, zoom: 1.25 }));

  await page.reload();
  await expect(reset).toHaveText("125%");
  await expect(artwork).toHaveAttribute("style", /80px.*45px.*scale\(1\.25\)/);

  await reset.click();
  await expect
    .poll(() =>
      page.evaluate((key) => window.localStorage.getItem(key), storageKey)
    )
    .toBe(JSON.stringify({ pan: { x: 0, y: 0 }, zoom: 1 }));

  await page.reload();
  await expect(reset).toHaveText("100%");
  await expect(artwork).toHaveAttribute("style", /0px.*0px.*scale\(1\)/);
});

test("validates comments and opens threads inward near the right edge", async ({
  page,
}) => {
  await openReview(page);

  await placeDraft(page, 0.35, 0.4);
  await expect(page.locator(".pending-comment")).toHaveAttribute(
    "data-side",
    "right"
  );
  await expect(
    page.getByRole("button", { name: "Post comment" })
  ).toBeDisabled();
  await page
    .getByRole("textbox", { name: "New comment" })
    .fill("Left-side review");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(
    page.getByText("Left-side review", { exact: true })
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await placeDraft(page, 0.9, 0.55);
  await expect(page.locator(".pending-comment")).toHaveAttribute(
    "data-side",
    "left"
  );
  await page
    .getByRole("textbox", { name: "New comment" })
    .fill("Right-edge review");
  await page.getByRole("button", { name: "Post comment" }).click();

  const anchors = page.getByTestId("comment-anchor");
  await expect(anchors).toHaveCount(2);
  await expect(anchors.nth(1)).toHaveAttribute("data-side", "left");
  expect(
    Number(await anchors.nth(1).getAttribute("data-anchor-x"))
  ).toBeCloseTo(0.9, 1);
});

test("keeps an anchor fixed to the image through zoom and pan", async ({
  page,
}) => {
  await openReview(page);
  await createComment(page, { text: "Stable anchor", x: 0.42, y: 0.35 });
  await page.keyboard.press("Escape");

  const anchor = page.getByTestId("comment-anchor");
  expect(
    await anchor.evaluate((node) => Boolean(node.closest(".canvas-document")))
  ).toBe(false);
  const before = await relativeAnchorPosition(page);
  expect(before.x).toBeCloseTo(0.42, 2);
  expect(before.y).toBeCloseTo(0.35, 2);

  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  expect(
    await anchor.evaluate((node) => {
      const transform = getComputedStyle(node).transform;
      return transform === "none" ? 1 : new DOMMatrix(transform).a;
    })
  ).toBeCloseTo(1, 3);

  const artwork = page.getByTestId("artwork");
  const bounds = await artwork.boundingBox();
  expect(bounds).not.toBeNull();
  const start = {
    x: bounds!.x + bounds!.width * 0.62,
    y: bounds!.y + bounds!.height * 0.62,
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 70, start.y + 40, { steps: 5 });
  await page.mouse.up();

  const after = await relativeAnchorPosition(page);
  expect(after.x).toBeCloseTo(before.x, 2);
  expect(after.y).toBeCloseTo(before.y, 2);
});

test("keeps every pin visible while an open card covers overlaps", async ({
  page,
}) => {
  await openReview(page);
  await createComment(page, {
    text: "Nearby comment behind the card",
    x: 0.58,
    y: 0.45,
  });
  await page.getByTestId("comment-anchor").click();

  await createComment(page, {
    text: "Selected foreground comment",
    x: 0.46,
    y: 0.38,
  });

  const anchors = page.getByTestId("comment-anchor");
  await expect(anchors).toHaveCount(2);
  await expect(anchors.nth(0)).toBeVisible();
  await expect(anchors.nth(1)).toBeVisible();

  const coveredPin = await anchors.nth(0).boundingBox();
  expect(coveredPin).not.toBeNull();
  const cardCoversPin = await page.evaluate(
    ({ x, y }) =>
      Boolean(document.elementFromPoint(x, y)?.closest(".review-thread")),
    {
      x: coveredPin!.x + coveredPin!.width / 2,
      y: coveredPin!.y + coveredPin!.height / 2,
    }
  );
  expect(cardCoversPin).toBe(true);
});

test("edits and deletes a comment across clients", async ({
  page,
  browser,
}) => {
  test.setTimeout(45_000);
  const url = await openReview(page);
  await createComment(page, { text: "Original wording" });

  const anchor = page.getByTestId("comment-anchor");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("textbox", { name: "Edit comment" }).fill("Discard me");
  await anchor.click();
  await expect(page.getByRole("textbox", { name: "Edit comment" })).toHaveCount(
    0
  );
  await anchor.click();
  await expect(
    page.getByRole("button", { name: "Edit", exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    page.getByRole("alertdialog", { name: "Confirm comment deletion" })
  ).toBeVisible();
  await anchor.click();
  await anchor.click();
  await expect(
    page.getByRole("button", { name: "Delete", exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = page.getByRole("textbox", { name: "Edit comment" });
  await editor.fill("Updated wording");
  await page.route("**/api/comments", async (route) => {
    if (route.request().method() !== "PATCH") {
      await route.continue();
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, 1_500));
    await route.continue();
  });
  const editResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/comments") &&
      response.request().method() === "PATCH"
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Updated wording", { exact: true })).toBeVisible({
    timeout: 750,
  });
  await expect((await editResponse).status()).toBe(200);
  await page.unroute("**/api/comments");

  const secondPage = await browser.newPage();
  await openReview(secondPage, url);
  await expect(secondPage.getByTestId("comment-anchor")).toHaveCount(1, {
    timeout: 15_000,
  });
  await secondPage.getByTestId("comment-anchor").click();
  await expect(
    secondPage.getByText("Updated wording", { exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    page.getByRole("alertdialog", { name: "Confirm comment deletion" })
  ).toContainText("Delete this comment?");
  const deleteResponse = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/comments") &&
      response.request().method() === "DELETE"
  );
  await page.getByRole("button", { name: "Yes, delete" }).click();
  await expect((await deleteResponse).status()).toBe(200);
  await expect(page.getByTestId("comment-anchor")).toHaveCount(0, {
    timeout: 15_000,
  });
  await expect(secondPage.getByTestId("comment-anchor")).toHaveCount(0, {
    timeout: 15_000,
  });
  await secondPage.close();
});

test("synchronizes new comments between two tabs", async ({
  page,
  browser,
}) => {
  const url = await openReview(page);
  const secondPage = await browser.newPage();
  await openReview(secondPage, `${url}&user=1`);
  await expect(secondPage.getByTestId("comment-anchor")).toHaveCount(0);

  const artwork = await page.getByTestId("artwork").boundingBox();
  expect(artwork).not.toBeNull();
  await page.mouse.move(
    artwork!.x + artwork!.width * 0.65,
    artwork!.y + artwork!.height * 0.55
  );
  const remoteCursor = secondPage.getByTestId("collaborator-cursor");
  await expect(remoteCursor).toContainText("Charlie Layne", {
    timeout: 15_000,
  });
  const cursorBeforeZoom = await relativeCollaboratorCursorPosition(secondPage);
  expect(cursorBeforeZoom.x).toBeCloseTo(0.65, 2);
  expect(cursorBeforeZoom.y).toBeCloseTo(0.55, 2);

  await secondPage.getByRole("button", { name: "Zoom in" }).click();
  const cursorAfterZoom = await relativeCollaboratorCursorPosition(secondPage);
  expect(cursorAfterZoom.x).toBeCloseTo(cursorBeforeZoom.x, 2);
  expect(cursorAfterZoom.y).toBeCloseTo(cursorBeforeZoom.y, 2);
  await secondPage.getByRole("button", { name: "Reset canvas view" }).click();

  const viewport = await page
    .getByLabel("Collaborative image canvas")
    .boundingBox();
  expect(viewport).not.toBeNull();
  await page.mouse.move(viewport!.x + 24, viewport!.y + 90);
  await expect(remoteCursor).toContainText("Charlie Layne", {
    timeout: 15_000,
  });
  await expect(remoteCursor).toHaveAttribute("data-space", "viewport");

  await page.mouse.move(10, 10);
  await expect(remoteCursor).toContainText("Charlie Layne");

  await createComment(page, { text: "Realtime feedback", x: 0.55, y: 0.6 });
  await expect(secondPage.getByTestId("comment-anchor")).toHaveCount(1, {
    timeout: 15_000,
  });
  await secondPage.getByTestId("comment-anchor").click();
  await expect(
    secondPage.getByText("Realtime feedback", { exact: true })
  ).toBeVisible();
  await expect(
    secondPage.locator(".lb-comment-author", { hasText: "Charlie Layne" })
  ).toBeVisible();

  await createComment(secondPage, {
    text: "Feedback from a second reviewer",
    x: 0.3,
    y: 0.3,
  });
  await expect(page.getByTestId("comment-anchor")).toHaveCount(2, {
    timeout: 15_000,
  });
  const anchors = page.getByTestId("comment-anchor");
  await anchors.nth(1).click();
  await expect(
    page.locator(".lb-comment-author", { hasText: "Mislav Abha" })
  ).toBeVisible();
  await secondPage.close();
});

test("filters duplicate identities and removes cursors after disconnect", async ({
  page,
  browser,
}) => {
  test.setTimeout(45_000);
  const url = await openReview(page);
  const sameUserPage = await browser.newPage();
  const differentUserPage = await browser.newPage();
  await openReview(sameUserPage, url);
  await openReview(differentUserPage, `${url}&user=1`);

  const artwork = await page.getByTestId("artwork").boundingBox();
  expect(artwork).not.toBeNull();
  await page.mouse.move(
    artwork!.x + artwork!.width * 0.4,
    artwork!.y + artwork!.height * 0.45
  );

  await expect(sameUserPage.getByTestId("collaborator-cursor")).toHaveCount(0);
  const differentUserCursor = differentUserPage.getByTestId(
    "collaborator-cursor"
  );
  await expect(differentUserCursor).toContainText("Charlie Layne", {
    timeout: 15_000,
  });

  await page.close();
  await expect(differentUserCursor).toHaveCount(0, { timeout: 15_000 });
  await sameUserPage.close();
  await differentUserPage.close();
});

test("keeps multiple reviewers visible while switching browser windows", async ({
  page,
  browser,
}) => {
  test.setTimeout(45_000);
  const url = await openReview(page);
  const secondReviewer = await browser.newPage();
  const thirdReviewer = await browser.newPage();
  await openReview(secondReviewer, `${url}&user=1`);
  await openReview(thirdReviewer, `${url}&user=2`);

  const secondArtwork = await secondReviewer
    .getByTestId("artwork")
    .boundingBox();
  expect(secondArtwork).not.toBeNull();
  await secondReviewer.mouse.move(
    secondArtwork!.x + secondArtwork!.width * 0.35,
    secondArtwork!.y + secondArtwork!.height * 0.4
  );
  await secondReviewer.mouse.move(10, 10);

  const thirdArtwork = await thirdReviewer.getByTestId("artwork").boundingBox();
  expect(thirdArtwork).not.toBeNull();
  await thirdReviewer.mouse.move(
    thirdArtwork!.x + thirdArtwork!.width * 0.7,
    thirdArtwork!.y + thirdArtwork!.height * 0.55
  );

  const cursors = page.getByTestId("collaborator-cursor");
  await expect(cursors).toHaveCount(2, { timeout: 15_000 });
  await expect(cursors.filter({ hasText: "Mislav Abha" })).toHaveCount(1);
  await expect(cursors.filter({ hasText: "Tatum Paolo" })).toHaveCount(1);

  await secondReviewer.close();
  await thirdReviewer.close();
});

test("places a comment with a plain click but never after a pan", async ({
  page,
}) => {
  await openReview(page);
  const artwork = page.getByTestId("artwork");
  const composer = page.getByRole("textbox", { name: "New comment" });
  const bounds = await artwork.boundingBox();
  expect(bounds).not.toBeNull();
  const point = {
    x: bounds!.x + bounds!.width * 0.3,
    y: bounds!.y + bounds!.height * 0.3,
  };

  // A drag pans the canvas and must not open the composer.
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 60, point.y + 30, { steps: 5 });
  await page.mouse.up();
  await expect(artwork).toHaveAttribute("style", /60px.*30px/);
  await expect(composer).toHaveCount(0);

  // A plain click places the composer without pressing "Comment" first.
  const moved = await artwork.boundingBox();
  await page.mouse.click(
    moved!.x + moved!.width * 0.3,
    moved!.y + moved!.height * 0.3
  );
  await expect(composer).toBeVisible();
  await composer.fill("Placed with a click");
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(
    page.getByText("Placed with a click", { exact: true })
  ).toBeVisible({ timeout: 15_000 });

  const anchor = page.getByTestId("comment-anchor");
  expect(Number(await anchor.getAttribute("data-anchor-x"))).toBeCloseTo(
    0.3,
    2
  );
  expect(Number(await anchor.getAttribute("data-anchor-y"))).toBeCloseTo(
    0.3,
    2
  );

  // With a thread open, clicking the artwork only closes the thread.
  await page.mouse.click(
    moved!.x + moved!.width * 0.6,
    moved!.y + moved!.height * 0.6
  );
  await expect(
    page.getByText("Placed with a click", { exact: true })
  ).toBeHidden();
  await expect(composer).toHaveCount(0);
});

async function artworkCentre(page: Page) {
  const box = await page.getByTestId("artwork").boundingBox();
  expect(box).not.toBeNull();
  return {
    x: box!.x + box!.width / 2,
    y: box!.y + box!.height / 2,
    width: box!.width,
  };
}

async function dragArtwork(page: Page, dx: number, dy: number, steps = 20) {
  // Start from the part of the artwork that is actually on screen.
  const centre = await artworkCentre(page);
  const viewport = await page
    .getByLabel("Collaborative image canvas")
    .boundingBox();
  const start = {
    x: Math.min(
      viewport!.x + viewport!.width - 40,
      Math.max(viewport!.x + 40, centre.x)
    ),
    y: Math.min(
      viewport!.y + viewport!.height - 40,
      Math.max(viewport!.y + 40, centre.y)
    ),
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + dx, start.y + dy, { steps });
  await page.mouse.up();
}

test("pans the artwork 1:1 with the pointer", async ({ page }) => {
  await openReview(page);
  await createComment(page, { text: "Pan anchor", x: 0.62, y: 0.4 });
  await page.keyboard.press("Escape");
  const before = await artworkCentre(page);
  const pinBefore = await relativeAnchorPosition(page);

  await dragArtwork(page, 200, 0);
  await expect
    .poll(async () => Math.abs((await artworkCentre(page)).x - before.x - 200))
    .toBeLessThanOrEqual(5);
  const afterX = await artworkCentre(page);
  expect(Math.abs(afterX.x - before.x - 200)).toBeLessThanOrEqual(5);
  expect(Math.abs(afterX.y - before.y)).toBeLessThanOrEqual(5);

  // A fast, few-step drag must also land exactly where the pointer stopped.
  await dragArtwork(page, -150, 90, 3);
  const afterXY = await artworkCentre(page);
  expect(Math.abs(afterXY.x - afterX.x + 150)).toBeLessThanOrEqual(5);
  expect(Math.abs(afterXY.y - afterX.y - 90)).toBeLessThanOrEqual(5);

  // Panning never creates a comment, and the pin stays on its anchor.
  await expect(page.getByRole("textbox", { name: "New comment" })).toHaveCount(
    0
  );
  await expect(page.getByTestId("comment-anchor")).toHaveCount(1);
  const pinAfter = await relativeAnchorPosition(page);
  expect(pinAfter.x).toBeCloseTo(pinBefore.x, 2);
  expect(pinAfter.y).toBeCloseTo(pinBefore.y, 2);
});

test("zoom buttons keep the image centre still and pins anchored", async ({
  page,
}) => {
  await openReview(page);
  await createComment(page, { text: "Zoom anchor", x: 0.3, y: 0.6 });
  await page.keyboard.press("Escape");
  await dragArtwork(page, 120, -60);
  const reset = page.getByRole("button", { name: "Reset canvas view" });
  const centre = await artworkCentre(page);
  const pin = await relativeAnchorPosition(page);

  for (const [button, label] of [
    ["Zoom in", "125%"],
    ["Zoom in", "150%"],
    ["Zoom out", "125%"],
    ["Zoom out", "100%"],
    ["Zoom out", "75%"],
  ] as const) {
    await page.getByRole("button", { name: button }).click();
    await expect(reset).toHaveText(label);
    const next = await artworkCentre(page);
    expect(Math.abs(next.x - centre.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(next.y - centre.y)).toBeLessThanOrEqual(1);
    const nextPin = await relativeAnchorPosition(page);
    expect(nextPin.x).toBeCloseTo(pin.x, 2);
    expect(nextPin.y).toBeCloseTo(pin.y, 2);
  }
});

test("keeps part of the image in view after a huge drag", async ({ page }) => {
  await openReview(page);
  await dragArtwork(page, 3000, 0, 6);

  const viewport = await page
    .getByLabel("Collaborative image canvas")
    .boundingBox();
  const dragged = await page.getByTestId("artwork").boundingBox();
  expect(dragged!.x).toBeLessThanOrEqual(viewport!.x + viewport!.width - 79);

  // Dragging back works immediately, so the clamp never traps the image.
  const before = await artworkCentre(page);
  await dragArtwork(page, -200, 0);
  const after = await artworkCentre(page);
  expect(Math.abs(after.x - before.x + 200)).toBeLessThanOrEqual(5);
});

test("opens threads upwards near the bottom of the canvas", async ({
  page,
}) => {
  await openReview(page);
  const artworkLocator = page.getByTestId("artwork");
  const initialHeight = (await artworkLocator.boundingBox())!.height;
  await page.getByRole("button", { name: "Zoom in" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(
    page.getByRole("button", { name: "Reset canvas view" })
  ).toHaveText("150%");
  await expect
    .poll(async () => (await artworkLocator.boundingBox())!.height)
    .toBeCloseTo(initialHeight * 1.5, 0);

  const artwork = await artworkLocator.boundingBox();
  const viewport = await page
    .getByLabel("Collaborative image canvas")
    .boundingBox();
  // Click just above the bottom edge of the visible canvas.
  await page.mouse.click(
    artwork!.x + artwork!.width * 0.3,
    viewport!.y + viewport!.height - 60
  );
  await expect(page.locator(".pending-comment")).toHaveAttribute(
    "data-align",
    "end"
  );
  const composer = await page.locator(".new-comment-composer").boundingBox();
  expect(composer!.y + composer!.height).toBeLessThanOrEqual(
    viewport!.y + viewport!.height
  );
});
