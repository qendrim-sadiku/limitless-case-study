import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { clampPan, Point, zoomAroundPoint } from "./canvas";

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 2.5;
const VIEWPORT_STORAGE_PREFIX = "limitless:canvas-viewport:";

export type CanvasLayout = {
  imageHeight: number;
  imageWidth: number;
  viewportHeight: number;
  /** Viewport position on the page, used to place fixed-position UI. */
  viewportLeft: number;
  viewportTop: number;
  viewportWidth: number;
};

export type CanvasView = {
  pan: Point;
  zoom: number;
};

const DEFAULT_VIEW: CanvasView = { pan: { x: 0, y: 0 }, zoom: 1 };

export function clampZoom(zoom: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/**
 * Personal pan/zoom state for one review room.
 *
 * - Every update goes through `constrain`, so zoom stays within its limits and
 *   the image can never be dragged completely out of view.
 * - Zooming keeps a focus point (viewport centre or cursor) fixed on screen.
 * - The view is saved per room in localStorage and restored on reload.
 */
export function useCanvasViewport(roomId: string, layout: CanvasLayout | null) {
  const [view, setView] = useState<CanvasView>(DEFAULT_VIEW);
  const [restoredRoomId, setRestoredRoomId] = useState<string | null>(null);
  const layoutRef = useRef(layout);

  useLayoutEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  const constrain = useCallback((next: CanvasView): CanvasView => {
    const zoom = clampZoom(next.zoom);
    const currentLayout = layoutRef.current;

    return {
      zoom,
      pan: currentLayout
        ? clampPan(next.pan, { ...currentLayout, zoom })
        : next.pan,
    };
  }, []);

  useEffect(() => {
    let savedView: CanvasView | null = null;

    try {
      const savedValue = window.localStorage.getItem(
        `${VIEWPORT_STORAGE_PREFIX}${roomId}`
      );
      savedView = savedValue ? parseSavedViewport(savedValue) : null;
    } catch {
      // Storage can be blocked (private mode, policies): use the default view.
    }

    setView(constrain(savedView ?? DEFAULT_VIEW));
    setRestoredRoomId(roomId);
  }, [constrain, roomId]);

  useEffect(() => {
    if (restoredRoomId !== roomId) {
      return;
    }

    try {
      window.localStorage.setItem(
        `${VIEWPORT_STORAGE_PREFIX}${roomId}`,
        JSON.stringify({ pan: view.pan, zoom: view.zoom })
      );
    } catch {
      // A blocked or full local store should not stop the canvas from working.
    }
  }, [restoredRoomId, roomId, view]);

  // Re-apply the pan limits when the window or image size changes.
  useEffect(() => {
    if (layout) {
      setView((current) => {
        const next = constrain(current);
        return next.pan.x === current.pan.x && next.pan.y === current.pan.y
          ? current
          : next;
      });
    }
  }, [constrain, layout]);

  const setPan = useCallback(
    (pan: Point) => setView((current) => constrain({ ...current, pan })),
    [constrain]
  );

  /** `focus` is measured from the viewport centre; omit it to zoom there. */
  const zoomTo = useCallback(
    (getNextZoom: (zoom: number) => number, focus: Point = { x: 0, y: 0 }) => {
      setView((current) => {
        const zoom = clampZoom(getNextZoom(current.zoom));
        return constrain({
          zoom,
          pan: zoomAroundPoint(current.pan, current.zoom, zoom, focus),
        });
      });
    },
    [constrain]
  );

  const reset = useCallback(() => setView(DEFAULT_VIEW), []);

  return { reset, setPan, view, zoomTo };
}

function parseSavedViewport(value: string): CanvasView | null {
  try {
    const saved = JSON.parse(value) as {
      pan?: { x?: unknown; y?: unknown };
      zoom?: unknown;
    };

    if (
      typeof saved.pan?.x !== "number" ||
      !Number.isFinite(saved.pan.x) ||
      typeof saved.pan.y !== "number" ||
      !Number.isFinite(saved.pan.y) ||
      typeof saved.zoom !== "number" ||
      !Number.isFinite(saved.zoom)
    ) {
      return null;
    }

    return {
      pan: { x: saved.pan.x, y: saved.pan.y },
      zoom: clampZoom(saved.zoom),
    };
  } catch {
    return null;
  }
}
