import { CommentBody, ThreadData } from "@liveblocks/client";
import { useRoom, useSelf } from "@liveblocks/react/suspense";
import {
  Comment,
  CommentPin,
  CommentProps,
  FloatingThread,
} from "@liveblocks/react-ui";
import {
  createContext,
  FormEvent,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getThreadSide } from "../canvas";
import { useMaxZIndex } from "../hooks";

type AnchoredThreadProps = {
  thread: ThreadData;
  zoom: number;
};

const ReviewCommentActionsContext = createContext<{
  commentId?: string;
  content: ReactNode;
  optimisticText: string | null;
}>({ content: null, optimisticText: null });

function ReviewComment(props: CommentProps) {
  const actions = useContext(ReviewCommentActionsContext);
  const [isExpanded, setIsExpanded] = useState(false);
  const isOptimisticComment =
    props.comment.id === actions.commentId && actions.optimisticText !== null;
  const text = isOptimisticComment
    ? actions.optimisticText || ""
    : getCommentText(props.comment.body);
  const isLong = text.length > 160;

  return (
    <Comment
      {...props}
      body={
        isOptimisticComment ? (
          <p className="optimistic-comment-body">{text}</p>
        ) : undefined
      }
      className={`${props.className || ""} review-comment ${isExpanded ? "is-expanded" : ""}`}
      additionalContent={
        <>
          {isLong ? (
            <button
              className="show-more-button"
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setIsExpanded((expanded) => !expanded);
              }}
              type="button"
            >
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

export function AnchoredThread({ thread, zoom }: AnchoredThreadProps) {
  const defaultOpen = useMemo(() => {
    return Number(new Date()) - Number(new Date(thread.createdAt)) <= 100;
  }, [thread]);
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
  const side = getThreadSide(thread.metadata.x);
  const currentZIndex = isOpen ? maxZIndex + 1 : thread.metadata.zIndex || 0;
  const canEdit = firstComment?.userId === currentUserId;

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

  const commentControls = canEdit ? (
    isEditing ? (
      <form className="inline-comment-editor" onSubmit={handleEdit}>
        <label htmlFor={`edit-${firstComment.id}`}>Edit comment</label>
        <textarea
          autoFocus
          disabled={isSaving}
          id={`edit-${firstComment.id}`}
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
        <span>Delete this comment?</span>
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
          {isDeleting ? "Deleting…" : "Delete"}
        </button>
      </div>
    )
  ) : null;

  return (
    <ReviewCommentActionsContext.Provider
      value={{
        commentId: firstComment?.id,
        content: commentControls,
        optimisticText,
      }}
    >
      <FloatingThread
        align="start"
        className="review-thread"
        defaultOpen={defaultOpen}
        components={{ Comment: ReviewComment }}
        onOpenChange={setIsOpen}
        open={isOpen}
        showActions={false}
        showComposer={false}
        showReactions={false}
        showResolveAction={false}
        side={side}
        sideOffset={10}
        thread={thread}
      >
        <div
          className="comment-anchor"
          data-anchor-x={thread.metadata.x}
          data-anchor-y={thread.metadata.y}
          data-side={side}
          data-testid="comment-anchor"
          onPointerDown={(event) => event.stopPropagation()}
          style={{
            left: `${thread.metadata.x * 100}%`,
            top: `${thread.metadata.y * 100}%`,
            transform: `translate(-50%, -50%) scale(${1 / zoom})`,
            zIndex: currentZIndex,
          }}
        >
          <CommentPin corner="top-left" userId={firstComment?.userId} />
        </div>
      </FloatingThread>
    </ReviewCommentActionsContext.Provider>
  );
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
