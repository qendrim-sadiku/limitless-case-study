import { CommentBody, ThreadData } from "@liveblocks/client";
import { useRoom, useSelf } from "@liveblocks/react/suspense";
import { CommentPin, FloatingThread } from "@liveblocks/react-ui";
import { FormEvent, useEffect, useMemo, useState } from "react";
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
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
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
    if (firstComment && !isEditing) {
      setEditText(getCommentText(firstComment.body));
    }
  }, [firstComment, isEditing]);

  const handleEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const text = editText.trim();
    if (!firstComment || !text) {
      return;
    }

    setIsSaving(true);
    setEditError(null);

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

      setIsEditing(false);
    } catch (error) {
      setEditError(
        error instanceof Error
          ? error.message
          : "The comment could not be updated."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <FloatingThread
        align="start"
        defaultOpen={defaultOpen}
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

      {(isOpen || isEditing) && canEdit ? (
        <div
          className="comment-edit-anchor"
          data-editing={isEditing || undefined}
          data-side={side}
          onPointerDown={(event) => event.stopPropagation()}
          style={{
            left: `${thread.metadata.x * 100}%`,
            top: `${thread.metadata.y * 100}%`,
            transform: `translate(-50%, -50%) scale(${1 / zoom})`,
            zIndex: currentZIndex + 1,
          }}
        >
          {isEditing ? (
            <form className="edit-comment-composer" onSubmit={handleEdit}>
              <label htmlFor={`edit-${firstComment.id}`}>Edit comment</label>
              <textarea
                autoFocus
                disabled={isSaving}
                id={`edit-${firstComment.id}`}
                onChange={(event) => setEditText(event.target.value)}
                rows={3}
                value={editText}
              />
              {editError ? (
                <p className="edit-comment-error" role="alert">
                  {editError}
                </p>
              ) : null}
              <div className="new-comment-actions">
                <button
                  disabled={isSaving}
                  onClick={() => setIsEditing(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button disabled={!editText.trim() || isSaving} type="submit">
                  {isSaving ? "Saving…" : "Save comment"}
                </button>
              </div>
            </form>
          ) : (
            <button
              className="edit-comment-button"
              onClick={() => setIsEditing(true)}
              type="button"
            >
              Edit comment
            </button>
          )}
        </div>
      ) : null}
    </>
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
