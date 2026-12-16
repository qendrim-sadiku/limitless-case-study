import { Liveblocks } from "@liveblocks/node";
import { NAMES } from "../../../database";
import { NextRequest, NextResponse } from "next/server";

/**
 * Authenticating your Liveblocks application
 * https://liveblocks.io/docs/api-reference/authentication
 */

export async function POST(request: NextRequest) {
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;

  if (!secret) {
    return new NextResponse("Missing LIVEBLOCKS_SECRET_KEY", { status: 403 });
  }

  const liveblocks = new Liveblocks({ secret });
  const { room } = (await request.json()) as { room?: unknown };

  if (
    typeof room !== "string" ||
    !room.startsWith("limitless:case-study:")
  ) {
    return new NextResponse("Invalid room", { status: 403 });
  }

  // Demo authentication uses a stable identity so reconnects and duplicate
  // development requests cannot switch the current user mid-session.
  const userIndex = 0;

  // Create a session for the current user (access token auth)
  const session = liveblocks.prepareSession(`user-${userIndex}`, {
    userInfo: {
      name: NAMES[userIndex],
      avatar: `https://liveblocks.io/avatars/avatar-${userIndex}.png`,
    },
  });

  // Grant this demo user access only to the room requested by the client.
  session.allow(room, ["*:write"]);

  // Authorize the user and return the result
  const { status, body } = await session.authorize();
  return new NextResponse(body, { status });
}
