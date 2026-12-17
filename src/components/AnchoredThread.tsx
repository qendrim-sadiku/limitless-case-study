import { CommentBody, ThreadData } from "@liveblocks/client";
import { useRoom, useSelf } from "@liveblocks/react/suspense";
import {
  Comment,
  CommentPin,
  CommentProps,
  FloatingThread,
} from "@liveblocks/react-ui";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import {
  CSSProperties,
  createContext,
  FormEvent,
  memo,
  ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { getThreadPlacement } from "../canvas";
import { MAX_COMMENT_LENGTH } from "../comment-limits";
import { useMaxZIndex } from "../hooks";
import { getUserColor } from "../user-colors";

type AnchoredThreadProps = {
  /** Open on mount: true for the thread the current user just created. */
  defaultOpen: boolean;
  onOpenChange: (threadId: string, open: boolean) => void;
  thread: ThreadData;
  viewportHeight: number;
  viewportWidth: number;
  /** Pin position in the unscaled viewport overlay, in CSS pixels. */
  x: number;
  y: number;
};

/** Approximate size of an open thread card, used to pick its side. */
const THREAD_CARD = { width: 300, height: 220 };
const THREAD_SIDE_OFFSET = 10;
/** Distance from the pin centre to the card: side offset plus half the pin. */
const THREAD_GAP = THREAD_SIDE_OFFSET + 16;

const ReviewCommentActionsContext = createContext<{
  commentId?: string;
  content: ReactNode;
  isEditing: boolean;
  optimisticText: string | null;
}>({ content: null, isEditing: false, optimisticText: null });

function ReviewComment(props: CommentProps) {
  const actions = useContext(ReviewCommentActionsContext);
  const [isExpanded, setIsExpanded] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const bodyRef = useRef<HTMLParagraphElement>(null);
  const isOptimisticComment =
    props.comment.id === actions.commentId && actions.optimisticText !== null;
  const text = isOptimisticComment
    ? actions.optimisticText || ""
    : getCommentText(props.comment.body);
  const color = getUserColor(props.comment.userId);
  const needsAggressiveWrapping = hasLongToken(text);
  const isEditingThisComment =
    props.comment.id === actions.commentId && actions.isEditing;

  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body || isExpanded) {
      return;
    }

    const measureOverflow = () => {
      setHasOverflow(body.scrollHeight > body.clientHeight + 1);
    };
    measureOverflow();

    const observer = new ResizeObserver(measureOverflow);
    observer.observe(body);
    return () => observer.disconnect();
  }, [isExpanded, text]);

  return (
    <Comment
      {...props}
      style={
        {
          ...props.style,
          "--comment-accent": color.accent,
          "--comment-tint": color.tint,
        } as CSSProperties
      }
      body={
        <p
          className={`review-comment-body ${isExpanded ? "is-expanded" : ""} ${needsAggressiveWrapping ? "break-long-token" : ""}`}
          ref={bodyRef}
        >
          {text}
        </p>
      }
      className={`${props.className || ""} review-comment ${isExpanded ? "is-expanded" : ""} ${isEditingThisComment ? "is-editing" : ""}`}
      additionalContent={
        <>
          {hasOverflow ? (
            <button
              aria-expanded={isExpanded}
              className="show-more-button"
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setIsExpanded((expanded) => !expanded);
              }}
              type="button"
            >
              {isExpanded ? (
                <ChevronUp aria-hidden size={13} />
              ) : (
                <ChevronDown aria-hidden size={13} />
              )}
              {isExpanded ? "Show less" : "Show more"}
            </button>
          ) : null}
          {props.comment.id === actions.commentId ? actions.content : null}
        </>
      }
      showActions={false}
      showReactions={false}
    />
  );
}

// Memoised so that unrelated canvas updates (panning state, banners, the
// composer) don't re-render every thread; pan/zoom still update x and y.
export const AnchoredThread = memo(function AnchoredThread({
  defaultOpen,
  onOpenChange,
  thread,
  viewportHeight,
  viewportWidth,
  x,
  y,
}: AnchoredThreadProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [optimisticText, setOptimisticText] = useState<string | null>(null);
  const firstComment = thread.comments[0];
  const [editText, setEditText] = useState(() =>
    firstComment ? getCommentText(firstComment.body) : ""
  );
  const currentUserId = useSelf((me) => me.id);
  const room = useRoom();
  const maxZIndex = useMaxZIndex();
  const isMobile = useMediaQuery("(max-width: 720px)");
  // Mobile cards are positioned by CSS around a fixed 50% split; on larger
  // screens the side and vertical direction follow the pin's screen position.
  const { side, align } = isMobile
    ? ({
        side: thread.metadata.x >= 0.5 ? "left" : "right",
        align: "start",
      } as const)
    : getThreadPlacement({
        anchorX: thread.metadata.x,
        card: THREAD_CARD,
        gap: THREAD_GAP,
        screen: { x, y },
        viewport: { height: viewportHeight, width: viewportWidth },
      });
  const currentZIndex = isOpen ? maxZIndex + 1 : thread.metadata.zIndex || 0;
  const canEdit = firstComment?.userId === currentUserId;
  const threadColor = getUserColor(firstComment?.userId || thread.id);

  // Tell the canvas which threads are open, so a click that only closes a
  // thread does not also start a new comment.
  useEffect(() => {
    onOpenChange(thread.id, isOpen);
    return () => onOpenChange(thread.id, false);
  }, [isOpen, onOpenChange, thread.id]);

  useEffect(() => {
    if (!firstComment) {
      return;
    }

    const persistedText = getCommentText(firstComment.body);

    if (optimisticText !== null && persistedText === optimisticText) {
      setOptimisticText(null);
      setEditText(persistedText);
      return;
    }

    if (!isEditing && optimisticText === null) {
      setEditText(persistedText);
    }
  }, [firstComment, isEditing, optimisticText]);

  const saveEdit = async () => {
    const text = editText.trim();
    if (!firstComment || !text) {
      return;
    }

    setActionError(null);
    setOptimisticText(text);
    setIsEditing(false);
    setIsSaving(true);

    try {
      const response = await fetch("/api/comments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.id,
          threadId: thread.id,
          commentId: firstComment.id,
          text,
        }),
      });

      if (!response.ok) {
        throw new Error("The comment could not be updated.");
      }
    } catch (error) {
      setOptimisticText(null);
      setIsEditing(true);
      setActionError(
        error instanceof Error
          ? error.message
          : "The comment could not be updated."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleEdit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    event.stopPropagation();
    void saveEdit();
  };

  const handleDelete = async () => {
    if (isDeleting || !firstComment) {
      return;
    }

    setIsDeleting(true);
    setActionError(null);

    try {
      const response = await fetch("/api/comments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: room.id,
          threadId: thread.id,
          commentId: firstComment.id,
        }),
      });

      if (!response.ok) {
        throw new Error("The comment could not be deleted.");
      }

      setIsOpen(false);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : "The comment could not be deleted."
      );
      setIsEditing(true);
    } finally {
      setIsDeleting(false);
      setIsConfirmingDelete(false);
    }
  };

  const startEditing = () => {
    setActionError(null);
    setIsConfirmingDelete(false);
    setIsEditing(true);
  };

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);

    if (!open) {
      setIsEditing(false);
      setIsConfirmingDelete(false);
      setActionError(null);

      if (firstComment) {
        setEditText(getCommentText(firstComment.body));
      }
    }
  };

  const commentControls = canEdit ? (
    isEditing ? (
      <form className="inline-comment-editor" onSubmit={handleEdit}>
        <label htmlFor={`edit-${firstComment.id}`}>
          <Pencil aria-hidden size={13} />
          Edit comment
        </label>
        <textarea
          autoFocus
          className={hasLongToken(editText) ? "break-long-token" : undefined}
          disabled={isSaving}
          id={`edit-${firstComment.id}`}
          maxLength={MAX_COMMENT_LENGTH}
          onChange={(event) => setEditText(event.target.value)}
          onPointerDown={(event) => event.stopPropagation()}
          rows={2}
          value={editText}
        />
        {actionError ? (
          <p className="edit-comment-error" role="alert">
            {actionError}
          </p>
        ) : null}
        <div className="inline-comment-actions">
          <button
            disabled={isSaving}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setIsEditing(false);
            }}
            type="button"
          >
            <X aria-hidden size={13} />
            Cancel
          </button>
          <button
            disabled={!editText.trim() || isSaving}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void saveEdit();
            }}
            type="button"
          >
            <Check aria-hidden size={13} />
            {isSaving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    ) : isConfirmingDelete ? (
      <div
        aria-label="Confirm comment deletion"
        className="delete-confirmation"
        role="alertdialog"
      >
        <span>
          <AlertTriangle aria-hidden size={14} />
          Delete this comment?
        </span>
        <div>
          <button
            disabled={isDeleting}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setIsConfirmingDelete(false);
            }}
            type="button"
          >
            <X aria-hidden size={13} />
            Cancel
          </button>
          <button
            className="delete-comment-button"
            disabled={isDeleting}
            onPointerDown={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void handleDelete();
            }}
            type="button"
          >
            <Trash2 aria-hidden size={13} />
            {isDeleting ? "Deleting…" : "Yes, delete"}
          </button>
        </div>
      </div>
    ) : (
      <div className="review-comment-actions">
        <button
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            startEditing();
          }}
          type="button"
        >
          <Pencil aria-hidden size={13} />
          Edit
        </button>
        <button
          className="delete-comment-button"
          disabled={isDeleting}
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setIsConfirmingDelete(true);
          }}
          type="button"
        >
          <Trash2 aria-hidden size={13} />
          {isDeleting ? "Deleting…" : "Delete"}
        </button>
      </div>
    )
  ) : null;
  const mobilePositionClass = !isMobile
    ? ""
    : thread.metadata.x < 0.25
      ? "review-thread-near-left"
      : thread.metadata.x > 0.75
        ? "review-thread-near-right"
        : "";

  return (
    <ReviewCommentActionsContext.Provider
      value={{
        commentId: firstComment?.id,
        content: commentControls,
        isEditing,
        optimisticText,
      }}
    >
      <FloatingThread
        align={align}
        className={`review-thread ${mobilePositionClass}`}
        components={{ Comment: ReviewComment }}
        onOpenChange={handleOpenChange}
        open={isOpen}
        showActions={false}
        showComposer={false}
        showReactions={false}
        showResolveAction={false}
        side={side}
        sideOffset={THREAD_SIDE_OFFSET}
        style={
          {
            "--comment-accent": threadColor.accent,
            "--comment-tint": threadColor.tint,
          } as CSSProperties
        }
        thread={thread}
      >
        <div
          className="comment-anchor"
          data-anchor-x={thread.metadata.x}
          data-align={align}
          data-anchor-y={thread.metadata.y}
          data-side={side}
          data-testid="comment-anchor"
          data-open={isOpen || undefined}
          onPointerDown={(event) => event.stopPropagation()}
          style={
            {
              "--comment-accent": threadColor.accent,
              left: `${x}px`,
              top: `${y}px`,
              transform: "translate(-50%, -50%)",
              zIndex: currentZIndex,
            } as CSSProperties
          }
        >
          <CommentPin corner="top-left" userId={firstComment?.userId} />
        </div>
      </FloatingThread>
    </ReviewCommentActionsContext.Provider>
  );
});

function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(query);
    const updateMatch = () => setMatches(media.matches);
    updateMatch();
    media.addEventListener("change", updateMatch);
    return () => media.removeEventListener("change", updateMatch);
  }, [query]);

  return matches;
}

function hasLongToken(text: string) {
  return text.split(/\s+/).some((token) => token.length > 18);
}

function getCommentText(body: CommentBody | undefined) {
  if (!body) {
    return "";
  }

  return body.content
    .map((paragraph) =>
      paragraph.children
        .map((child) => {
          if (child.type === "mention") {
            return `@${child.id}`;
          }

          if (child.type === "link") {
            return child.text || child.url;
          }

          return child.text;
        })
        .join("")
    )
    .join("\n");
}
