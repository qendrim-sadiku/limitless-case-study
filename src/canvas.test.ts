import { describe, expect, it } from "vitest";
import { getImageAnchor, getThreadSide, projectImageAnchor } from "./canvas";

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
