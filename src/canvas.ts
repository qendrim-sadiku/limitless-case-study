export type ImageAnchor = {
  x: number;
  y: number;
};

export type Point = {
  x: number;
  y: number;
};

export type Size = {
  height: number;
  width: number;
};

type CanvasProjection = {
  imageHeight: number;
  imageWidth: number;
  panX: number;
  panY: number;
  viewportHeight: number;
  viewportWidth: number;
  zoom: number;
};

type ImageBounds = {
  bottom: number;
  height: number;
  left: number;
  right: number;
  top: number;
  width: number;
};

export type ThreadSide = "left" | "right";
export type ThreadAlign = "start" | "end";

export type ThreadPlacement = {
  /** Which side of the pin the card opens on. */
  side: ThreadSide;
  /** "start" grows the card downwards from the pin, "end" grows it upwards. */
  align: ThreadAlign;
};

const THREAD_FLIP_THRESHOLD = 0.7;

/** Pointer movement (in CSS pixels) below which a press counts as a click. */
export const CLICK_MOVE_TOLERANCE = 4;

/** How much of the image (in CSS pixels) must stay inside the viewport. */
export const MIN_VISIBLE_IMAGE = 80;

export function getImageAnchor(
  point: Point,
  bounds: ImageBounds
): ImageAnchor | null {
  const isOutsideImage =
    point.x < bounds.left ||
    point.x > bounds.right ||
    point.y < bounds.top ||
    point.y > bounds.bottom;

  if (isOutsideImage || bounds.width <= 0 || bounds.height <= 0) {
    return null;
  }

  return {
    x: (point.x - bounds.left) / bounds.width,
    y: (point.y - bounds.top) / bounds.height,
  };
}

/** Image-edge rule from the brief: anchors in the right 30% open inwards. */
export function getThreadSide(anchorX: number): ThreadSide {
  return anchorX >= THREAD_FLIP_THRESHOLD ? "left" : "right";
}

/**
 * Chooses where a thread card opens.
 *
 * The image-edge rule decides the preferred side. The pin's on-screen position
 * then overrides it when the card would not fit inside the visible canvas on
 * that side but would fit on the other one (for example when zoomed in).
 * Near the bottom of the canvas the card grows upwards instead of downwards.
 */
export function getThreadPlacement({
  anchorX,
  card,
  gap,
  padding = 12,
  screen,
  viewport,
}: {
  anchorX: number;
  card: Size;
  gap: number;
  padding?: number;
  screen: Point;
  viewport: Size;
}): ThreadPlacement {
  const preferredSide = getThreadSide(anchorX);
  const fitsRight = screen.x + gap + card.width <= viewport.width - padding;
  const fitsLeft = screen.x - gap - card.width >= padding;

  let side = preferredSide;
  if (preferredSide === "right" && !fitsRight && fitsLeft) {
    side = "left";
  } else if (preferredSide === "left" && !fitsLeft && fitsRight) {
    side = "right";
  }

  const fitsBelow = screen.y + card.height <= viewport.height - padding;
  const fitsAbove = screen.y - card.height >= padding;
  const align: ThreadAlign = !fitsBelow && fitsAbove ? "end" : "start";

  return { side, align };
}

export function projectImageAnchor(
  anchor: ImageAnchor,
  projection: CanvasProjection
): Point {
  return {
    x:
      projection.viewportWidth / 2 +
      projection.panX +
      (anchor.x - 0.5) * projection.imageWidth * projection.zoom,
    y:
      projection.viewportHeight / 2 +
      projection.panY +
      (anchor.y - 0.5) * projection.imageHeight * projection.zoom,
  };
}

/**
 * Returns the pan that keeps `focus` (measured from the viewport centre) over
 * the same image pixel when the zoom changes from `zoom` to `nextZoom`.
 * Pass `{ x: 0, y: 0 }` to zoom around the centre of the viewport.
 */
export function zoomAroundPoint(
  pan: Point,
  zoom: number,
  nextZoom: number,
  focus: Point
): Point {
  const ratio = nextZoom / zoom;

  return {
    x: focus.x - (focus.x - pan.x) * ratio,
    y: focus.y - (focus.y - pan.y) * ratio,
  };
}

/** Keeps at least `minVisible` pixels of the image inside the viewport. */
export function clampPan(
  pan: Point,
  {
    imageHeight,
    imageWidth,
    viewportHeight,
    viewportWidth,
    zoom,
  }: Omit<CanvasProjection, "panX" | "panY">,
  minVisible = MIN_VISIBLE_IMAGE
): Point {
  const maxX = Math.max(
    0,
    viewportWidth / 2 + (imageWidth * zoom) / 2 - minVisible
  );
  const maxY = Math.max(
    0,
    viewportHeight / 2 + (imageHeight * zoom) / 2 - minVisible
  );

  return {
    x: Math.min(maxX, Math.max(-maxX, pan.x)),
    y: Math.min(maxY, Math.max(-maxY, pan.y)),
  };
}

export function isClick(start: Point, end: Point) {
  return Math.hypot(end.x - start.x, end.y - start.y) < CLICK_MOVE_TOLERANCE;
}
