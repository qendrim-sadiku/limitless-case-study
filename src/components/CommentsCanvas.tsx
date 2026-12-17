import {
  useErrorListener,
  useRoom,
  useSelf,
  useStatus,
  useThreads,
  useUpdateMyPresence,
} from "@liveblocks/react/suspense";
import {
  PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import { ChevronDown, ImageOff, Minus, Plus, RotateCcw, X } from "lucide-react";
import { AnchoredThread } from "./AnchoredThread";
import { CollaboratorCursors } from "./CollaboratorCursors";
import { PlaceThreadButton, useCommentPlacement } from "./PlaceThreadButton";
import {
  getImageAnchor,
  getThreadPlacement,
  isClick,
  Point,
  projectImageAnchor,
} from "../canvas";
import { NAMES } from "../database";
import {
  CanvasLayout,
  MAX_ZOOM,
  MIN_ZOOM,
  useCanvasViewport,
} from "../useCanvasViewport";

const ZOOM_STEP = 0.25;
/** Approximate size of the new-comment composer, used to pick its side. */
const COMPOSER_CARD = { width: 300, height: 190 };
const COMPOSER_GAP = 26;

type PointerSession = {
  isDragging: boolean;
  pointerId: number;
  start: Point;
  startPan: Point;
  /** A thread was open: this press closes it rather than placing a comment. */
  threadWasOpen: boolean;
};

type PresenceCursor = Liveblocks["Presence"]["cursor"];

export function CommentsCanvas() {
  const { threads } = useThreads();
  const room = useRoom();
  const updateMyPresence = useUpdateMyPresence();
  const connectionStatus = useStatus();
  const [isPanning, setIsPanning] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [canvasLayout, setCanvasLayout] = useState<CanvasLayout | null>(null);
  const [lastCreatedThreadId, setLastCreatedThreadId] = useState<string | null>(
    null
  );
  const { reset, setPan, view, zoomTo } = useCanvasViewport(
    room.id,
    canvasLayout
  );
  const placement = useCommentPlacement();
  const viewRef = useRef(view);
  const pointerSession = useRef<PointerSession | null>(null);
  const pendingPan = useRef<Point | null>(null);
  const panFrame = useRef<number | null>(null);
  const openThreadIds = useRef(new Set<string>());
  const pendingCursor = useRef<PresenceCursor>(null);
  const cursorFrame = useRef<number | null>(null);
  const documentRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    viewRef.current = view;
  }, [view]);

  useErrorListener(
    useCallback((error) => {
      setOperationError(
        error.message || "Your latest comment could not be saved."
      );
    }, [])
  );

  useEffect(() => {
    if (!operationError) {
      return;
    }

    const timeout = window.setTimeout(() => setOperationError(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [operationError]);

  useLayoutEffect(() => {
    const documentElement = documentRef.current;
    const viewportElement = viewportRef.current;
    if (!documentElement || !viewportElement) {
      return;
    }

    const updateLayout = () => {
      const viewportBounds = viewportElement.getBoundingClientRect();
      const nextLayout: CanvasLayout = {
        imageHeight: documentElement.offsetHeight,
        imageWidth: documentElement.offsetWidth,
        viewportHeight: viewportElement.clientHeight,
        viewportLeft: viewportBounds.left,
        viewportTop: viewportBounds.top,
        viewportWidth: viewportElement.clientWidth,
      };

      setCanvasLayout((currentLayout) =>
        currentLayout &&
        (Object.keys(nextLayout) as (keyof CanvasLayout)[]).every(
          (key) => currentLayout[key] === nextLayout[key]
        )
          ? currentLayout
          : nextLayout
      );
    };

    updateLayout();
    const observer = new ResizeObserver(updateLayout);
    observer.observe(documentElement);
    observer.observe(viewportElement);
    return () => observer.disconnect();
  }, []);

  // Ctrl/Cmd + wheel (and trackpad pinch, which browsers report as a wheel
  // event with ctrlKey) zooms around the cursor. React's onWheel is passive,
  // so a native listener is needed to stop the browser zooming the page.
  useEffect(() => {
    const viewportElement = viewportRef.current;
    if (!viewportElement) {
      return;
    }

    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) {
        return;
      }

      event.preventDefault();
      const bounds = viewportElement.getBoundingClientRect();
      const delta = Math.max(-20, Math.min(20, event.deltaY));
      zoomTo((zoom) => zoom * Math.exp(-delta * 0.01), {
        x: event.clientX - bounds.left - bounds.width / 2,
        y: event.clientY - bounds.top - bounds.height / 2,
      });
    };

    viewportElement.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewportElement.removeEventListener("wheel", handleWheel);
  }, [zoomTo]);

  const publishCursor = useCallback(
    (cursor: PresenceCursor) => {
      pendingCursor.current = cursor;

      if (cursorFrame.current !== null) {
        return;
      }

      cursorFrame.current = window.requestAnimationFrame(() => {
        cursorFrame.current = null;
        updateMyPresence({ cursor: pendingCursor.current });
      });
    },
    [updateMyPresence]
  );

  const handleCursorMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const imageBounds = documentRef.current?.getBoundingClientRect();
      const viewportBounds = viewportRef.current?.getBoundingClientRect();
      const imageAnchor = imageBounds
        ? getImageAnchor({ x: event.clientX, y: event.clientY }, imageBounds)
        : null;

      if (imageAnchor) {
        publishCursor({ space: "image", ...imageAnchor });
        return;
      }

      if (viewportBounds) {
        publishCursor({
          space: "viewport",
          x: (event.clientX - viewportBounds.left) / viewportBounds.width,
          y: (event.clientY - viewportBounds.top) / viewportBounds.height,
        });
      }
    },
    [publishCursor]
  );

  useEffect(() => {
    return () => {
      if (cursorFrame.current !== null) {
        window.cancelAnimationFrame(cursorFrame.current);
      }
      if (panFrame.current !== null) {
        window.cancelAnimationFrame(panFrame.current);
      }
      updateMyPresence({ cursor: null });
    };
  }, [updateMyPresence]);

  const handleThreadOpenChange = useCallback(
    (threadId: string, open: boolean) => {
      if (open) {
        openThreadIds.current.add(threadId);
      } else {
        openThreadIds.current.delete(threadId);
      }
    },
    []
  );

  // A press on the artwork is either a pan (moved at least
  // CLICK_MOVE_TOLERANCE px) or a click, which places a new comment there.
  const handlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) {
        return;
      }

      event.currentTarget.setPointerCapture(event.pointerId);
      pointerSession.current = {
        isDragging: false,
        pointerId: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        startPan: viewRef.current.pan,
        threadWasOpen: openThreadIds.current.size > 0,
      };
    },
    []
  );

  const flushPan = useCallback(() => {
    if (panFrame.current !== null) {
      window.cancelAnimationFrame(panFrame.current);
      panFrame.current = null;
    }
    if (pendingPan.current) {
      setPan(pendingPan.current);
      pendingPan.current = null;
    }
  }, [setPan]);

  const handlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const session = pointerSession.current;

      if (!session || session.pointerId !== event.pointerId) {
        return;
      }

      const current = { x: event.clientX, y: event.clientY };
      if (!session.isDragging) {
        if (isClick(session.start, current)) {
          return;
        }
        session.isDragging = true;
        setIsPanning(true);
      }

      // Coalesce pointer moves into one state update per animation frame so
      // panning stays smooth even with many pins to reposition.
      pendingPan.current = {
        x: session.startPan.x + current.x - session.start.x,
        y: session.startPan.y + current.y - session.start.y,
      };
      if (panFrame.current === null) {
        panFrame.current = window.requestAnimationFrame(flushPan);
      }
    },
    [flushPan]
  );

  const endPointerSession = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const session = pointerSession.current;
      if (!session || session.pointerId !== event.pointerId) {
        return null;
      }

      pointerSession.current = null;
      flushPan();
      setIsPanning(false);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      return session;
    },
    [flushPan]
  );

  const { placeAt } = placement;
  const handlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const session = endPointerSession(event);

      if (
        !session ||
        session.isDragging ||
        session.threadWasOpen ||
        imageError
      ) {
        return;
      }

      const bounds = documentRef.current?.getBoundingClientRect();
      const anchor = bounds
        ? getImageAnchor({ x: event.clientX, y: event.clientY }, bounds)
        : null;
      if (anchor) {
        placeAt(anchor);
      }
    },
    [endPointerSession, imageError, placeAt]
  );

  const pendingAnchor =
    placement.placement.mode === "placed" ? placement.placement.anchor : null;
  const pendingScreenPosition =
    pendingAnchor && canvasLayout
      ? projectImageAnchor(pendingAnchor, {
          ...canvasLayout,
          panX: view.pan.x,
          panY: view.pan.y,
          zoom: view.zoom,
        })
      : null;
  const composerPlacement =
    pendingAnchor && pendingScreenPosition && canvasLayout
      ? getThreadPlacement({
          anchorX: pendingAnchor.x,
          card: COMPOSER_CARD,
          gap: COMPOSER_GAP,
          screen: pendingScreenPosition,
          viewport: {
            height: canvasLayout.viewportHeight,
            width: canvasLayout.viewportWidth,
          },
        })
      : ({ side: "right", align: "start" } as const);

  return (
    <div className="canvas-shell">
      <header className="canvas-header">
        <div>
          <p className="canvas-eyebrow">Creative review</p>
          <h1>Campaign direction</h1>
        </div>
        <div className="canvas-header-actions">
          <p className="canvas-hint">Click the artwork to leave feedback</p>
          <ConnectionStatus status={connectionStatus} />
        </div>
      </header>

      <div
        className="canvas-viewport"
        aria-label="Collaborative image canvas"
        onPointerMove={handleCursorMove}
        ref={viewportRef}
      >
        <div className="canvas-reviewer-control">
          <DemoUserSwitcher />
        </div>

        <div
          className="canvas-document"
          data-image-error={imageError || undefined}
          data-panning={isPanning || undefined}
          data-testid="artwork"
          onPointerCancel={endPointerSession}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          ref={documentRef}
          style={{
            transform: `translate(calc(-50% + ${view.pan.x}px), calc(-50% + ${view.pan.y}px)) scale(${view.zoom})`,
          }}
        >
          <Image
            alt="Campaign artwork reading Move with intent"
            className="canvas-image"
            draggable={false}
            height={800}
            onError={() => setImageError(true)}
            onLoad={() => setImageError(false)}
            priority
            src="/campaign-review.svg"
            width={1200}
          />

          {imageError ? (
            <div className="image-error" role="alert">
              <ImageOff aria-hidden size={28} />
              <strong>Artwork unavailable</strong>
              <span>
                Comments are paused until it loads. Refresh the page to try
                again.
              </span>
            </div>
          ) : null}
        </div>

        <div className="comments-layer">
          {canvasLayout
            ? threads.map((thread) => {
                const position = projectImageAnchor(
                  { x: thread.metadata.x, y: thread.metadata.y },
                  {
                    ...canvasLayout,
                    panX: view.pan.x,
                    panY: view.pan.y,
                    zoom: view.zoom,
                  }
                );

                return (
                  <AnchoredThread
                    defaultOpen={thread.id === lastCreatedThreadId}
                    key={thread.id}
                    onOpenChange={handleThreadOpenChange}
                    thread={thread}
                    viewportHeight={canvasLayout.viewportHeight}
                    viewportWidth={canvasLayout.viewportWidth}
                    x={position.x}
                    y={position.y}
                  />
                );
              })
            : null}
        </div>

        {canvasLayout ? (
          <CollaboratorCursors layout={canvasLayout} view={view} />
        ) : null}

        <div className="canvas-controls" aria-label="Canvas zoom controls">
          <button
            aria-label="Zoom out"
            disabled={view.zoom <= MIN_ZOOM}
            onClick={() => zoomTo((zoom) => zoom - ZOOM_STEP)}
            type="button"
          >
            <Minus aria-hidden size={17} />
          </button>
          <button
            aria-label="Reset canvas view"
            className="zoom-value"
            onClick={reset}
            type="button"
          >
            <RotateCcw aria-hidden size={13} />
            {Math.round(view.zoom * 100)}%
          </button>
          <button
            aria-label="Zoom in"
            disabled={view.zoom >= MAX_ZOOM}
            onClick={() => zoomTo((zoom) => zoom + ZOOM_STEP)}
            type="button"
          >
            <Plus aria-hidden size={17} />
          </button>
        </div>

        <PlaceThreadButton
          composerPlacement={composerPlacement}
          composerPosition={
            pendingScreenPosition && canvasLayout
              ? {
                  x: canvasLayout.viewportLeft + pendingScreenPosition.x,
                  y: canvasLayout.viewportTop + pendingScreenPosition.y,
                }
              : null
          }
          controller={placement}
          disabled={imageError}
          documentRef={documentRef}
          onCreated={setLastCreatedThreadId}
        />

        {operationError ? (
          <div className="operation-error" role="alert">
            <span>{operationError}</span>
            <button
              aria-label="Dismiss error"
              onClick={() => setOperationError(null)}
              type="button"
            >
              <X aria-hidden size={16} />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function DemoUserSwitcher() {
  const currentUserId = useSelf((me) => me.id);
  const currentUserInfo = useSelf((me) => me.info);
  const currentUserIndex = Number(currentUserId.replace("user-", ""));

  return (
    <label className="demo-user-switcher">
      <img alt="" src={currentUserInfo.avatar} />
      <span className="demo-user-copy">
        <span>Reviewing as</span>
        <strong>{currentUserInfo.name}</strong>
      </span>
      <ChevronDown aria-hidden size={15} />
      <select
        aria-label="Demo reviewer"
        onChange={(event) => {
          const params = new URLSearchParams(window.location.search);
          params.set("user", event.target.value);
          window.location.search = params.toString();
        }}
        value={Number.isInteger(currentUserIndex) ? currentUserIndex : 0}
      >
        {NAMES.map((name, index) => (
          <option key={name} value={index}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

function ConnectionStatus({
  status,
}: {
  status:
    | "initial"
    | "connecting"
    | "connected"
    | "reconnecting"
    | "disconnected";
}) {
  const label =
    status === "connected"
      ? "Live"
      : status === "reconnecting"
        ? "Reconnecting"
        : status === "disconnected"
          ? "Offline"
          : "Connecting";

  return (
    <div className="connection-status" data-status={status} role="status">
      <span aria-hidden />
      {label}
    </div>
  );
}
