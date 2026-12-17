export type ImageAnchor = {
  x: number;
  y: number;
};

type Point = {
  x: number;
  y: number;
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

const THREAD_FLIP_THRESHOLD = 0.7;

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

export function getThreadSide(anchorX: number): ThreadSide {
  return anchorX >= THREAD_FLIP_THRESHOLD ? "left" : "right";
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
