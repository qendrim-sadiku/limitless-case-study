import { ThreadData } from "@liveblocks/client";
import { useThreads, useEditThreadMetadata } from "@liveblocks/react/suspense";
import {
  DataRef,
  DndContext,
  DragEndEvent,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  PointerEvent as ReactPointerEvent,
  useCallback,
  useRef,
  useState,
} from "react";
import Image from "next/image";
import { PlaceThreadButton } from "./PlaceThreadButton";
import { DraggableThread } from "./DraggableThread";
import { useMaxZIndex } from "../hooks";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

type Pan = {
  x: number;
  y: number;
};

type PanSession = Pan & {
  pointerId: number;
  startX: number;
  startY: number;
};

export function CommentsCanvas() {
  const { threads } = useThreads();
  const editThreadMetadata = useEditThreadMetadata();
  const maxZIndex = useMaxZIndex();
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Pan>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panSession = useRef<PanSession | null>(null);

  const updateZoom = useCallback((nextZoom: number) => {
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom)));
  }, []);

  const resetViewport = useCallback(() => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
  }, []);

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

  // Allow click event on avatar if thread moved less than 3px
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 3,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        distance: 3,
      },
    })
  );

  // On drag end, update thread metadata with new coords and highest z-index
  const handleDragEnd = useCallback(
    ({ active, delta }: DragEndEvent) => {
      const thread = (active.data as DataRef<{ thread: ThreadData }>).current
        ?.thread;
      if (!thread) {
        return;
      }
      editThreadMetadata({
        threadId: thread.id,
        metadata: {
          x: thread.metadata.x + delta.x,
          y: thread.metadata.y + delta.y,
          zIndex: maxZIndex + 1,
        },
      });
    },
    [editThreadMetadata, maxZIndex]
  );

  return (
    <div className="canvas-shell">
      <header className="canvas-header">
        <div>
          <p className="canvas-eyebrow">Creative review</p>
          <h1>Campaign direction</h1>
        </div>
        <p className="canvas-hint">Place feedback directly on the artwork</p>
      </header>

      <div className="canvas-viewport" aria-label="Collaborative image canvas">
        <div
          className="canvas-document"
          data-panning={isPanning || undefined}
          onPointerCancel={handlePanEnd}
          onPointerDown={handlePanStart}
          onPointerMove={handlePanMove}
          onPointerUp={handlePanEnd}
          style={{
            transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
          }}
        >
          <Image
            alt="Campaign artwork reading Move with intent"
            className="canvas-image"
            draggable={false}
            height={800}
            priority
            src="/campaign-review.svg"
            width={1200}
          />
        </div>

        <div className="canvas-controls" aria-label="Canvas zoom controls">
          <button
            aria-label="Zoom out"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => updateZoom(zoom - ZOOM_STEP)}
            type="button"
          >
            −
          </button>
          <button
            aria-label="Reset canvas view"
            className="zoom-value"
            onClick={resetViewport}
            type="button"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            aria-label="Zoom in"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => updateZoom(zoom + ZOOM_STEP)}
            type="button"
          >
            +
          </button>
        </div>

        <div className="comments-layer">
          <DndContext onDragEnd={handleDragEnd} sensors={sensors}>
            {threads.map((thread) => (
              <DraggableThread key={thread.id} thread={thread} />
            ))}
          </DndContext>
        </div>
        <PlaceThreadButton />
      </div>
    </div>
  );
}
