"use client";

import { LiveblocksProvider } from "@liveblocks/react";
import { PropsWithChildren, Suspense } from "react";

export function Providers({ children }: PropsWithChildren) {
  return (
    <LiveblocksProvider
      authEndpoint={async (room) => {
        const user = new URLSearchParams(window.location.search).get("user");
        const response = await fetch("/api/liveblocks-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room, user }),
        });

        if (response.status === 401 || response.status === 403) {
          // "forbidden" tells Liveblocks to stop retrying: a missing or
          // rejected key will not fix itself, so the UI can show why instead
          // of spinning forever.
          return {
            error: "forbidden",
            reason: (await response.text()) || "Access denied",
          };
        }

        if (!response.ok) {
          // Anything else (5xx, network) may be temporary, so let Liveblocks
          // retry with its built-in backoff.
          throw new Error("Liveblocks authentication failed");
        }

        return response.json();
      }}
      // Get users' info from their ID
      resolveUsers={async ({ userIds }) => {
        const searchParams = new URLSearchParams(
          userIds.map((userId) => ["userIds", userId])
        );
        const response = await fetch(`/api/users?${searchParams}`);

        if (!response.ok) {
          throw new Error("Problem resolving users");
        }

        const users = await response.json();
        return users;
      }}
      // Find a list of users that match the current search term
      resolveMentionSuggestions={async ({ text }) => {
        const response = await fetch(
          `/api/users/search?text=${encodeURIComponent(text)}`
        );

        if (!response.ok) {
          throw new Error("Problem resolving mention suggestions");
        }

        const userIds = await response.json();
        return userIds;
      }}
    >
      <Suspense>{children}</Suspense>
    </LiveblocksProvider>
  );
}
