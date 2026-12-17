import { describe, expect, it } from "vitest";
import {
  clampPan,
  getImageAnchor,
  getThreadPlacement,
  getThreadSide,
  isClick,
  projectImageAnchor,
  zoomAroundPoint,
} from "./canvas";

describe("getImageAnchor", () => {
  const bounds = {
    bottom: 700,
    height: 400,
    left: 100,
    right: 700,
    top: 300,
    width: 600,
  };

  it("converts a screen point to normalized image coordinates", () => {
    expect(getImageAnchor({ x: 400, y: 500 }, bounds)).toEqual({
      x: 0.5,
      y: 0.5,
    });
  });

  it("keeps the same normalized anchor after pan and zoom", () => {
    const transformedBounds = {
      bottom: 850,
      height: 600,
      left: 220,
      right: 1120,
      top: 250,
      width: 900,
    };

    expect(getImageAnchor({ x: 670, y: 550 }, transformedBounds)).toEqual({
      x: 0.5,
      y: 0.5,
    });
  });

  it("rejects points outside the image", () => {
    expect(getImageAnchor({ x: 90, y: 500 }, bounds)).toBeNull();
  });

  it("rejects an image without measurable dimensions", () => {
    expect(
      getImageAnchor({ x: 100, y: 300 }, { ...bounds, height: 0, width: 0 })
    ).toBeNull();
  });
});

describe("getThreadSide", () => {
  it("opens to the right when there is image space available", () => {
    expect(getThreadSide(0.25)).toBe("right");
    expect(getThreadSide(0.69)).toBe("right");
  });

  it("opens inward near the right edge", () => {
    expect(getThreadSide(0.7)).toBe("left");
    expect(getThreadSide(0.95)).toBe("left");
  });
});

describe("projectImageAnchor", () => {
  it("projects a normalized anchor into the unscaled viewport overlay", () => {
    expect(
      projectImageAnchor(
        { x: 0.75, y: 0.25 },
        {
          imageHeight: 400,
          imageWidth: 600,
          panX: 40,
          panY: -20,
          viewportHeight: 800,
          viewportWidth: 1000,
          zoom: 1.5,
        }
      )
    ).toEqual({ x: 765, y: 230 });
  });

  it("keeps the center anchor aligned with pan at every zoom", () => {
    expect(
      projectImageAnchor(
        { x: 0.5, y: 0.5 },
        {
          imageHeight: 400,
          imageWidth: 600,
          panX: 24,
          panY: 18,
          viewportHeight: 600,
          viewportWidth: 800,
          zoom: 2.5,
        }
      )
    ).toEqual({ x: 424, y: 318 });
  });
});

describe("getThreadPlacement", () => {
  const base = {
    card: { width: 300, height: 220 },
    gap: 26,
    viewport: { width: 1200, height: 800 },
  };

  it("follows the image-edge rule when the card fits", () => {
    expect(
      getThreadPlacement({ ...base, anchorX: 0.3, screen: { x: 400, y: 200 } })
    ).toEqual({ side: "right", align: "start" });
    expect(
      getThreadPlacement({ ...base, anchorX: 0.8, screen: { x: 700, y: 200 } })
    ).toEqual({ side: "left", align: "start" });
  });

  it("opens inwards when a zoomed-in pin is near the viewport's right edge", () => {
    expect(
      getThreadPlacement({ ...base, anchorX: 0.5, screen: { x: 1000, y: 200 } })
    ).toEqual({ side: "left", align: "start" });
  });

  it("opens to the right when a left-preferring pin is near the left edge", () => {
    expect(
      getThreadPlacement({ ...base, anchorX: 0.9, screen: { x: 150, y: 200 } })
    ).toEqual({ side: "right", align: "start" });
  });

  it("keeps the preferred side when neither side fits", () => {
    expect(
      getThreadPlacement({
        ...base,
        anchorX: 0.2,
        screen: { x: 200, y: 200 },
        viewport: { width: 420, height: 800 },
      }).side
    ).toBe("right");
  });

  it("opens upwards near the bottom edge", () => {
    expect(
      getThreadPlacement({ ...base, anchorX: 0.3, screen: { x: 400, y: 700 } })
    ).toEqual({ side: "right", align: "end" });
  });
});

describe("zoomAroundPoint", () => {
  it("scales the pan when zooming around the viewport centre", () => {
    expect(zoomAroundPoint({ x: 40, y: -20 }, 1, 2, { x: 0, y: 0 })).toEqual({
      x: 80,
      y: -40,
    });
  });

  it("leaves the pan unchanged when zooming around the image centre", () => {
    // The image centre sits at `pan` relative to the viewport centre, so using
    // it as the focus is what the zoom buttons do: no sideways jump.
    expect(
      zoomAroundPoint({ x: 120, y: -60 }, 1, 1.5, { x: 120, y: -60 })
    ).toEqual({ x: 120, y: -60 });
  });

  it("keeps the image pixel under the cursor fixed", () => {
    const projection = {
      imageHeight: 400,
      imageWidth: 600,
      viewportHeight: 800,
      viewportWidth: 1000,
    };
    const anchor = { x: 0.8, y: 0.3 };
    const pan = { x: 30, y: 10 };
    const before = projectImageAnchor(anchor, {
      ...projection,
      panX: pan.x,
      panY: pan.y,
      zoom: 1,
    });
    const focus = {
      x: before.x - projection.viewportWidth / 2,
      y: before.y - projection.viewportHeight / 2,
    };
    const nextPan = zoomAroundPoint(pan, 1, 1.75, focus);
    const after = projectImageAnchor(anchor, {
      ...projection,
      panX: nextPan.x,
      panY: nextPan.y,
      zoom: 1.75,
    });

    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });
});

describe("clampPan", () => {
  const layout = {
    imageHeight: 400,
    imageWidth: 600,
    viewportHeight: 800,
    viewportWidth: 1000,
    zoom: 1,
  };

  it("leaves a pan that keeps the image visible untouched", () => {
    expect(clampPan({ x: 120, y: -90 }, layout)).toEqual({ x: 120, y: -90 });
  });

  it("uses the scaled image size for the limits", () => {
    // At 2x: 500 + 600 - 80 = 1020 horizontally, 400 + 400 - 80 = 720 vertically.
    expect(clampPan({ x: 5000, y: 5000 }, { ...layout, zoom: 2 })).toEqual({
      x: 1020,
      y: 720,
    });
  });

  it("stops the image from leaving the viewport", () => {
    // 500 + 300 - 80 = 720 horizontally, 400 + 200 - 80 = 520 vertically.
    expect(clampPan({ x: 5000, y: -5000 }, layout)).toEqual({
      x: 720,
      y: -520,
    });
  });
});

describe("isClick", () => {
  it("treats tiny pointer movement as a click and larger movement as a drag", () => {
    expect(isClick({ x: 10, y: 10 }, { x: 12, y: 12 })).toBe(true);
    expect(isClick({ x: 10, y: 10 }, { x: 16, y: 10 })).toBe(false);
  });
});
