import { useCreateThread, useSelf } from "@liveblocks/react/suspense";
import { CommentPin } from "@liveblocks/react-ui";
import { MessageSquarePlus, MousePointer2, Send, X } from "lucide-react";
import {
  CSSProperties,
  FormEvent,
  RefObject,
  useCallback,
  useEffect,
  useState,
} from "react";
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
  const creatorId = useSelf((me) => me.id);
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
        disabled={!creatorId}
        onClick={() => setState("placing")}
        type="button"
      >
        <MessageSquarePlus aria-hidden size={17} />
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
          <MousePointer2 aria-hidden size={14} />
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
  const createThread = useCreateThread();
  const maxZIndex = useMaxZIndex();
  const [comment, setComment] = useState("");
  const side = getThreadSide(anchor.x);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const text = comment.trim();
    if (!text) {
      return;
    }

    createThread({
      body: {
        version: 1,
        content: [
          {
            type: "paragraph",
            children: [{ text }],
          },
        ],
      },
      metadata: {
        x: anchor.x,
        y: anchor.y,
        zIndex: maxZIndex + 1,
      },
    });
    onSubmit();
  };

  return (
    <div
      className="pending-comment"
      data-side={side}
      onPointerDown={(event) => event.stopPropagation()}
      style={
        {
          left: anchor.clientX,
          top: anchor.clientY,
          "--comment-x": `${anchor.clientX}px`,
          "--comment-y": `${anchor.clientY}px`,
        } as CSSProperties
      }
    >
      <CommentPin
        className="pending-comment-anchor"
        corner="top-left"
        userId={creatorId}
      />
      <form className="new-comment-composer" onSubmit={handleSubmit}>
        <label htmlFor="new-comment">New comment</label>
        <textarea
          autoFocus
          id="new-comment"
          onChange={(event) => setComment(event.target.value)}
          placeholder="Write a comment…"
          rows={3}
          value={comment}
        />
        <div className="new-comment-actions">
          <button onClick={onSubmit} type="button">
            <X aria-hidden size={13} />
            Cancel
          </button>
          <button disabled={!comment.trim()} type="submit">
            <Send aria-hidden size={13} />
            Post comment
          </button>
        </div>
      </form>
    </div>
  );
}
