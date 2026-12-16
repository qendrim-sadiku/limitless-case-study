import { ThreadData } from "@liveblocks/client";
import { CommentPin, FloatingThread } from "@liveblocks/react-ui";
import { useMemo, useState } from "react";
import { getThreadSide } from "../canvas";
import { useMaxZIndex } from "../hooks";

type AnchoredThreadProps = {
  thread: ThreadData;
  zoom: number;
};

export function AnchoredThread({ thread, zoom }: AnchoredThreadProps) {
  const defaultOpen = useMemo(() => {
    return Number(new Date()) - Number(new Date(thread.createdAt)) <= 100;
  }, [thread]);
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const maxZIndex = useMaxZIndex();
  const side = getThreadSide(thread.metadata.x);
  const currentZIndex = isOpen ? maxZIndex + 1 : thread.metadata.zIndex || 0;

  return (
    <FloatingThread
      align="start"
      defaultOpen={defaultOpen}
      onOpenChange={setIsOpen}
      open={isOpen}
      side={side}
      sideOffset={10}
      thread={thread}
    >
      <div
        className="comment-anchor"
        onPointerDown={(event) => event.stopPropagation()}
        style={{
          left: `${thread.metadata.x * 100}%`,
          top: `${thread.metadata.y * 100}%`,
          transform: `translate(-50%, -50%) scale(${1 / zoom})`,
          zIndex: currentZIndex,
        }}
      >
        <CommentPin corner="top-left" userId={thread.comments[0]?.userId} />
      </div>
    </FloatingThread>
  );
}
