import { useRoom, useSelf } from "@liveblocks/react";
import { useHasPermissionAccess } from "@liveblocks/react/_private";
import { CommentPin, FloatingComposer } from "@liveblocks/react-ui";
import { RefObject, useCallback, useEffect, useState } from "react";
import { getImageAnchor, getThreadSide, ImageAnchor } from "../canvas";
import { useMaxZIndex } from "../hooks";

type PendingAnchor = ImageAnchor & {
  clientX: number;
  clientY: number;
};

type PlaceThreadButtonProps = {
  documentRef: RefObject<HTMLDivElement | null>;
};

export function PlaceThreadButton({ documentRef }: PlaceThreadButtonProps) {
  const room = useRoom();
  const creatorId = useSelf((me) => me.id);
  const canComment = useHasPermissionAccess(
    room.id,
    "comments:public",
    "write"
  );
  const [state, setState] = useState<"initial" | "placing" | "placed">(
    "initial"
  );
  const [anchor, setAnchor] = useState<PendingAnchor | null>(null);

  const reset = useCallback(() => {
    setState("initial");
    setAnchor(null);
  }, []);

  useEffect(() => {
    if (state === "initial") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        reset();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [reset, state]);

  return (
    <>
      <button
        aria-label="Add a comment"
        className="add-comment-button"
        disabled={!creatorId || !canComment}
        onClick={() => setState("placing")}
        type="button"
      >
        <span aria-hidden>+</span>
        Comment
      </button>

      {state !== "initial" ? (
        <div
          className="placement-overlay"
          onClick={(event) => {
            if (state !== "placing") {
              reset();
              return;
            }

            const bounds = documentRef.current?.getBoundingClientRect();
            const imageAnchor = bounds
              ? getImageAnchor({ x: event.clientX, y: event.clientY }, bounds)
              : null;

            if (!imageAnchor) {
              reset();
              return;
            }

            setAnchor({
              ...imageAnchor,
              clientX: event.clientX,
              clientY: event.clientY,
            });
            setState("placed");
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            reset();
          }}
        />
      ) : null}

      {state === "placing" ? (
        <div className="placement-instruction" role="status">
          Click the artwork to place your comment · Esc to cancel
        </div>
      ) : null}

      {state === "placed" && anchor && creatorId ? (
        <ThreadComposer
          anchor={anchor}
          creatorId={creatorId}
          onSubmit={reset}
        />
      ) : null}
    </>
  );
}

function ThreadComposer({
  anchor,
  creatorId,
  onSubmit,
}: {
  anchor: PendingAnchor;
  creatorId: string;
  onSubmit: () => void;
}) {
  const maxZIndex = useMaxZIndex();

  return (
    <FloatingComposer
      defaultOpen
      metadata={{
        x: anchor.x,
        y: anchor.y,
        zIndex: maxZIndex + 1,
      }}
      onComposerSubmit={onSubmit}
      side={getThreadSide(anchor.x)}
      sideOffset={10}
    >
      <CommentPin
        className="pending-comment-anchor"
        corner="top-left"
        style={{
          left: anchor.clientX,
          top: anchor.clientY,
        }}
        userId={creatorId}
      />
    </FloatingComposer>
  );
}
