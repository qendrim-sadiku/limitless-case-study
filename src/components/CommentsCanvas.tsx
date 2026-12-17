import {
  useErrorListener,
  useOthers,
  useRoom,
  useSelf,
  useStatus,
  useThreads,
  useUpdateMyPresence,
} from "@liveblocks/react/suspense";
import {
  CSSProperties,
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
import { PlaceThreadButton } from "./PlaceThreadButton";
import { getImageAnchor, projectImageAnchor } from "../canvas";
import { NAMES } from "../database";
import { getUserColor } from "../user-colors";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;
const VIEWPORT_STORAGE_PREFIX = "limitless:canvas-viewport:";

type Pan = {
  x: number;
  y: number;
};

type PanSession = Pan & {
  pointerId: number;
  startX: number;
  startY: number;
};

type CanvasLayout = {
  imageHeight: number;
  imageWidth: number;
  viewportHeight: number;
  viewportWidth: number;
};

type PresenceCursor = Liveblocks["Presence"]["cursor"];

export function CommentsCanvas() {
  const { threads } = useThreads();
  const room = useRoom();
  const others = useOthers();
  const currentUserId = useSelf((me) => me.id);
  const updateMyPresence = useUpdateMyPresence();
  const connectionStatus = useStatus();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pan>({ x: 0, y: 0 });
  const [restoredRoomId, setRestoredRoomId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [canvasLayout, setCanvasLayout] = useState<CanvasLayout | null>(null);
  const panSession = useRef<PanSession | null>(null);
  const pendingCursor = useRef<PresenceCursor>(null);
  const cursorFrame = useRef<number | null>(null);
  const documentRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    const fallback = { pan: { x: 0, y: 0 }, zoom: 1 };

    try {
      const savedValue = window.localStorage.getItem(
        `${VIEWPORT_STORAGE_PREFIX}${room.id}`
      );
      const savedViewport = savedValue
        ? parseSavedViewport(savedValue)
        : fallback;

      setPan(savedViewport?.pan ?? fallback.pan);
      setZoom(savedViewport?.zoom ?? fallback.zoom);
    } catch {
      setPan(fallback.pan);
      setZoom(fallback.zoom);
    }

    setRestoredRoomId(room.id);
  }, [room.id]);

  useEffect(() => {
    if (restoredRoomId !== room.id) {
      return;
    }

    try {
      window.localStorage.setItem(
        `${VIEWPORT_STORAGE_PREFIX}${room.id}`,
        JSON.stringify({ pan, zoom })
      );
    } catch {
      // A blocked or full local store should not stop the canvas from working.
    }
  }, [pan, restoredRoomId, room.id, zoom]);

  useLayoutEffect(() => {
    const documentElement = documentRef.current;
    const viewportElement = viewportRef.current;
    if (!documentElement || !viewportElement) {
      return;
    }

    const updateLayout = () => {
      const nextLayout = {
        imageHeight: documentElement.offsetHeight,
        imageWidth: documentElement.offsetWidth,
        viewportHeight: viewportElement.clientHeight,
        viewportWidth: viewportElement.clientWidth,
      };

      setCanvasLayout((currentLayout) =>
        currentLayout &&
        currentLayout.imageHeight === nextLayout.imageHeight &&
        currentLayout.imageWidth === nextLayout.imageWidth &&
        currentLayout.viewportHeight === nextLayout.viewportHeight &&
        currentLayout.viewportWidth === nextLayout.viewportWidth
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

  const updateZoom = useCallback((nextZoom: number) => {
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom)));
  }, []);

  const resetViewport = useCallback(() => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
  }, []);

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
      updateMyPresence({ cursor: null });
    };
  }, [updateMyPresence]);

  const handlePanStart = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) {
        return;
      }

      event.currentTarget.setPointerCapture(event.pointerId);
      panSession.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        x: pan.x,
        y: pan.y,
      };
      setIsPanning(true);
    },
    [pan]
  );

  const handlePanMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const session = panSession.current;

      if (!session || session.pointerId !== event.pointerId) {
        return;
      }

      setPan({
        x: session.x + event.clientX - session.startX,
        y: session.y + event.clientY - session.startY,
      });
    },
    []
  );

  const handlePanEnd = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (panSession.current?.pointerId !== event.pointerId) {
        return;
      }

      panSession.current = null;
      setIsPanning(false);
      event.currentTarget.releasePointerCapture(event.pointerId);
    },
    []
  );

  return (
    <div className="canvas-shell">
      <header className="canvas-header">
        <div>
          <p className="canvas-eyebrow">Creative review</p>
          <h1>Campaign direction</h1>
        </div>
        <div className="canvas-header-actions">
          <p className="canvas-hint">Place feedback directly on the artwork</p>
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
          data-panning={isPanning || undefined}
          data-testid="artwork"
          onPointerCancel={handlePanEnd}
          onPointerDown={handlePanStart}
          onPointerMove={handlePanMove}
          onPointerUp={handlePanEnd}
          ref={documentRef}
          style={{
            transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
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
              <span>Refresh the page to try loading the image again.</span>
            </div>
          ) : null}
        </div>

        <div className="comments-layer">
          {canvasLayout
            ? threads.map((thread) => (
                <AnchoredThread
                  key={thread.id}
                  position={projectImageAnchor(
                    { x: thread.metadata.x, y: thread.metadata.y },
                    {
                      ...canvasLayout,
                      panX: pan.x,
                      panY: pan.y,
                      zoom,
                    }
                  )}
                  thread={thread}
                />
              ))
            : null}
        </div>

        <div aria-hidden className="collaborator-cursors">
          {canvasLayout
            ? others.map((other) => {
                const cursor = other.presence.cursor;
                if (!cursor || other.id === currentUserId) {
                  return null;
                }

                const position =
                  cursor.space === "image"
                    ? projectImageAnchor(cursor, {
                        ...canvasLayout,
                        panX: pan.x,
                        panY: pan.y,
                        zoom,
                      })
                    : {
                        x: cursor.x * canvasLayout.viewportWidth,
                        y: cursor.y * canvasLayout.viewportHeight,
                      };
                const userId = other.id || `connection-${other.connectionId}`;
                const color = getUserColor(userId);

                return (
                  <div
                    className="collaborator-cursor"
                    data-space={cursor.space}
                    data-testid="collaborator-cursor"
                    key={other.connectionId}
                    style={
                      {
                        "--cursor-color": color.accent,
                        left: position.x,
                        top: position.y,
                      } as CSSProperties
                    }
                  >
                    <svg aria-hidden viewBox="0 0 24 30">
                      <path d="M2.1 2.3 21 15.1l-8.1 1.7-4.5 7.5z" />
                    </svg>
                    <span>{other.info?.name || "Collaborator"}</span>
                  </div>
                );
              })
            : null}
        </div>

        <div className="canvas-controls" aria-label="Canvas zoom controls">
          <button
            aria-label="Zoom out"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => updateZoom(zoom - ZOOM_STEP)}
            type="button"
          >
            <Minus aria-hidden size={17} />
          </button>
          <button
            aria-label="Reset canvas view"
            className="zoom-value"
            onClick={resetViewport}
            type="button"
          >
            <RotateCcw aria-hidden size={13} />
            {Math.round(zoom * 100)}%
          </button>
          <button
            aria-label="Zoom in"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => updateZoom(zoom + ZOOM_STEP)}
            type="button"
          >
            <Plus aria-hidden size={17} />
          </button>
        </div>

        <PlaceThreadButton documentRef={documentRef} />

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

function parseSavedViewport(value: string): { pan: Pan; zoom: number } | null {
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
      zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, saved.zoom)),
    };
  } catch {
    return null;
  }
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
