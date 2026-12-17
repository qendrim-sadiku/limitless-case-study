import { Liveblocks } from "@liveblocks/node";
import { NextRequest, NextResponse } from "next/server";
import { MAX_COMMENT_LENGTH } from "../../../comment-limits";

type CommentIdentifiers = {
  commentId: string;
  roomId: string;
  threadId: string;
};

export async function PATCH(request: NextRequest) {
  const liveblocks = getLiveblocks();
  if (!liveblocks) {
    return new NextResponse("Missing LIVEBLOCKS_SECRET_KEY", { status: 500 });
  }

  const payload = (await request.json()) as Record<string, unknown>;
  const identifiers = getCommentIdentifiers(payload);
  const text = payload.text;

  if (
    !identifiers ||
    typeof text !== "string" ||
    !text.trim() ||
    text.trim().length > MAX_COMMENT_LENGTH
  ) {
    return new NextResponse("Invalid comment edit", { status: 400 });
  }

  try {
    if (!(await isOwnedComment(liveblocks, identifiers, getUserId(request)))) {
      return new NextResponse("Comment not found", { status: 404 });
    }

    await liveblocks.editComment({
      ...identifiers,
      data: {
        body: {
          version: 1,
          content: [
            {
              type: "paragraph",
              children: [{ text: text.trim() }],
            },
          ],
        },
      },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Liveblocks comment edit failed", error);
    return new NextResponse("Could not edit comment", { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const liveblocks = getLiveblocks();
  if (!liveblocks) {
    return new NextResponse("Missing LIVEBLOCKS_SECRET_KEY", { status: 500 });
  }

  const payload = (await request.json()) as Record<string, unknown>;
  const identifiers = getCommentIdentifiers(payload);

  if (!identifiers) {
    return new NextResponse("Invalid comment deletion", { status: 400 });
  }

  try {
    if (!(await isOwnedComment(liveblocks, identifiers, getUserId(request)))) {
      return new NextResponse("Comment not found", { status: 404 });
    }

    await liveblocks.deleteComment(identifiers);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Liveblocks comment deletion failed", error);
    return new NextResponse("Could not delete comment", { status: 500 });
  }
}

function getLiveblocks() {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;
  return secret ? new Liveblocks({ secret }) : null;
}

function getCommentIdentifiers(
  payload: Record<string, unknown>
): CommentIdentifiers | null {
  const { commentId, roomId, threadId } = payload;

  if (
    typeof roomId !== "string" ||
    !roomId.startsWith("limitless:case-study:") ||
    typeof threadId !== "string" ||
    !threadId.startsWith("th_") ||
    typeof commentId !== "string" ||
    !commentId.startsWith("cm_")
  ) {
    return null;
  }

  return { commentId, roomId, threadId };
}

async function isOwnedComment(
  liveblocks: Liveblocks,
  { commentId, roomId, threadId }: CommentIdentifiers,
  userId: string
) {
  const thread = await getThreadWithRetry(liveblocks, roomId, threadId);
  const comment = thread.comments.find((item) => item.id === commentId);
  return comment?.userId === userId;
}

function getUserId(request: NextRequest) {
  const userId = request.cookies.get("limitless-demo-user")?.value;
  return userId && /^user-\d+$/.test(userId) ? userId : "user-0";
}

async function getThreadWithRetry(
  liveblocks: Liveblocks,
  roomId: string,
  threadId: string
) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      return await liveblocks.getThread({ roomId, threadId });
    } catch (error) {
      if (attempt === 5) {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }

  throw new Error("Thread not found");
}
