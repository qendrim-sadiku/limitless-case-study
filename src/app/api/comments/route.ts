import { Liveblocks } from "@liveblocks/node";
import { NextRequest, NextResponse } from "next/server";

const DEMO_USER_ID = "user-0";

export async function PATCH(request: NextRequest) {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;

  if (!secret) {
    return new NextResponse("Missing LIVEBLOCKS_SECRET_KEY", { status: 500 });
  }

  const payload = (await request.json()) as Record<string, unknown>;
  const { commentId, roomId, text, threadId } = payload;

  if (
    typeof roomId !== "string" ||
    !roomId.startsWith("limitless:case-study:") ||
    typeof threadId !== "string" ||
    !threadId.startsWith("th_") ||
    typeof commentId !== "string" ||
    !commentId.startsWith("cm_") ||
    typeof text !== "string" ||
    !text.trim() ||
    text.trim().length > 2_000
  ) {
    return new NextResponse("Invalid comment edit", { status: 400 });
  }

  const liveblocks = new Liveblocks({ secret });

  try {
    let thread;

    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        thread = await liveblocks.getThread({ roomId, threadId });
        break;
      } catch (error) {
        if (attempt === 5) {
          throw error;
        }

        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }

    if (!thread) {
      return new NextResponse("Comment not found", { status: 404 });
    }

    const comment = thread.comments.find((item) => item.id === commentId);

    if (!comment || comment.userId !== DEMO_USER_ID) {
      return new NextResponse("Comment not found", { status: 404 });
    }

    await liveblocks.editComment({
      roomId,
      threadId,
      commentId,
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
