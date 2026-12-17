import { useCreateThread, useSelf } from "@liveblocks/react/suspense";
import { CommentPin } from "@liveblocks/react-ui";
import { MessageSquarePlus, MousePointer2, Send, X } from "lucide-react";
import {
  CSSProperties,
  FormEvent,
  RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { getImageAnchor, ImageAnchor, Point, ThreadPlacement } from "../canvas";
import { MAX_COMMENT_LENGTH } from "../comment-limits";
import { useMaxZIndex } from "../hooks";

export type Placement =
  | { mode: "idle" }
  | { mode: "placing" }
  | { mode: "placed"; anchor: ImageAnchor };

export type CommentPlacementController = ReturnType<typeof useCommentPlacement>;

/**
 * State machine for creating a comment:
 * idle → placing (Comment button) → placed (click on the artwork) → idle.
 * A plain click on the artwork jumps straight from idle to placed.
 */
export function useCommentPlacement() {
  const [placement, setPlacement] = useState<Placement>({ mode: "idle" });

  const cancel = useCallback(() => setPlacement({ mode: "idle" }), []);
  const startPlacing = useCallback(() => setPlacement({ mode: "placing" }), []);
  const placeAt = useCallback(
    (anchor: ImageAnchor) => setPlacement({ mode: "placed", anchor }),
    []
  );

  useEffect(() => {
    if (placement.mode === "idle") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        cancel();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cancel, placement.mode]);

  return { cancel, placeAt, placement, startPlacing };
}

type PlaceThreadButtonProps = {
  /** Composer position in page (fixed) coordinates, projected from the anchor. */
  composerPosition: Point | null;
  composerPlacement: ThreadPlacement;
  controller: CommentPlacementController;
  disabled: boolean;
  documentRef: RefObject<HTMLDivElement | null>;
  onCreated: (threadId: string) => void;
};

export function PlaceThreadButton({
  composerPlacement,
  composerPosition,
  controller,
  disabled,
  documentRef,
  onCreated,
}: PlaceThreadButtonProps) {
  const creatorId = useSelf((me) => me.id);
  const { cancel, placeAt, placement, startPlacing } = controller;

  return (
    <>
      <button
        aria-label="Add a comment"
        className="add-comment-button"
        disabled={!creatorId || disabled}
        onClick={startPlacing}
        type="button"
      >
        <MessageSquarePlus aria-hidden size={17} />
        Comment
      </button>

      {placement.mode !== "idle" ? (
        <div
          className="placement-overlay"
          onClick={(event) => {
            if (placement.mode !== "placing") {
              cancel();
              return;
            }

            const bounds = documentRef.current?.getBoundingClientRect();
            const imageAnchor = bounds
              ? getImageAnchor({ x: event.clientX, y: event.clientY }, bounds)
              : null;

            if (imageAnchor) {
              placeAt(imageAnchor);
            } else {
              cancel();
            }
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            cancel();
          }}
        />
      ) : null}

      {placement.mode === "placing" ? (
        <div className="placement-instruction" role="status">
          <MousePointer2 aria-hidden size={14} />
          Click the artwork to place your comment · Esc to cancel
        </div>
      ) : null}

      {placement.mode === "placed" && composerPosition && creatorId ? (
        <ThreadComposer
          anchor={placement.anchor}
          creatorId={creatorId}
          onClose={cancel}
          onCreated={onCreated}
          placement={composerPlacement}
          position={composerPosition}
        />
      ) : null}
    </>
  );
}

function ThreadComposer({
  anchor,
  creatorId,
  onClose,
  onCreated,
  placement,
  position,
}: {
  anchor: ImageAnchor;
  creatorId: string;
  onClose: () => void;
  onCreated: (threadId: string) => void;
  placement: ThreadPlacement;
  position: Point;
}) {
  const createThread = useCreateThread();
  const maxZIndex = useMaxZIndex();
  const [comment, setComment] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Focus without scrolling: the composer is fixed-position, and letting the
  // browser scroll an ancestor into view would move the artwork under it.
  useEffect(() => {
    textareaRef.current?.focus({ preventScroll: true });
  }, []);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const text = comment.trim();
    if (!text || text.length > MAX_COMMENT_LENGTH) {
      return;
    }

    const thread = createThread({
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
    onCreated(thread.id);
    onClose();
  };

  return (
    <div
      className="pending-comment"
      data-align={placement.align}
      data-side={placement.side}
      onPointerDown={(event) => event.stopPropagation()}
      style={
        {
          left: position.x,
          top: position.y,
          "--comment-x": `${position.x}px`,
          "--comment-y": `${position.y}px`,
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
          id="new-comment"
          maxLength={MAX_COMMENT_LENGTH}
          onChange={(event) => setComment(event.target.value)}
          placeholder="Write a comment…"
          ref={textareaRef}
          rows={3}
          value={comment}
        />
        <div className="new-comment-actions">
          <button onClick={onClose} type="button">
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
