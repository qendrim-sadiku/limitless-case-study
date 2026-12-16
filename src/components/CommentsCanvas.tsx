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
import { useCallback } from "react";
import Image from "next/image";
import { PlaceThreadButton } from "./PlaceThreadButton";
import { DraggableThread } from "./DraggableThread";
import { useMaxZIndex } from "../hooks";

export function CommentsCanvas() {
  const { threads } = useThreads();
  const editThreadMetadata = useEditThreadMetadata();
  const maxZIndex = useMaxZIndex();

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
        <div className="canvas-document">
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
