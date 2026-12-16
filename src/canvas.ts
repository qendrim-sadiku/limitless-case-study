export type ImageAnchor = {
  x: number;
  y: number;
};

type Point = {
  x: number;
  y: number;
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
