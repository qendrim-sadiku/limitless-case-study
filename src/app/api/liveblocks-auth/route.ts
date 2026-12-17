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
  const { room, user } = (await request.json()) as {
    room?: unknown;
    user?: unknown;
  };

  if (typeof room !== "string" || !room.startsWith("limitless:case-study:")) {
    return new NextResponse("Invalid room", { status: 403 });
  }

  const requestedUserIndex =
    typeof user === "string" && user.trim() !== "" ? Number(user) : 0;
  const userIndex =
    Number.isInteger(requestedUserIndex) && NAMES[requestedUserIndex]
      ? requestedUserIndex
      : 0;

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
  const response = new NextResponse(body, { status });
  response.cookies.set("limitless-demo-user", `user-${userIndex}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
  return response;
}
