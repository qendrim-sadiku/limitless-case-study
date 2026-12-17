"use client";

import { PropsWithChildren, useCallback, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { RoomProvider } from "@liveblocks/react/suspense";
import { Loading } from "../components/Loading";
import {
  ClientSideSuspense,
  useErrorListener,
  useRoom,
} from "@liveblocks/react";
import { ErrorBoundary } from "react-error-boundary";
import { CommentsCanvas } from "../components/CommentsCanvas";

export default function Page() {
  const roomId = useReviewRoomId();

  return (
    <RoomProvider id={roomId} initialPresence={{ cursor: null }}>
      <ErrorBoundary
        fallbackRender={({ resetErrorBoundary }) => (
          <ErrorScreen
            label="Connection error"
            onRetry={resetErrorBoundary}
            title="We couldn't open this review."
          >
            Check the Liveblocks configuration and your network connection, then
            try again.
          </ErrorScreen>
        )}
      >
        <RoomConnectionGate>
          <ClientSideSuspense fallback={<Loading />}>
            <CommentsCanvas />
          </ClientSideSuspense>
        </RoomConnectionGate>
      </ErrorBoundary>
    </RoomProvider>
  );
}

/**
 * Liveblocks stops retrying when authentication is refused (see Providers).
 * Without this gate the Suspense fallback would spin forever, so we listen for
 * that connection error and explain what went wrong instead.
 */
function RoomConnectionGate({ children }: PropsWithChildren) {
  const room = useRoom();
  const [connectionError, setConnectionError] = useState<string | null>(null);

  useErrorListener(
    useCallback((error) => {
      if (error.context.type === "ROOM_CONNECTION_ERROR") {
        setConnectionError(error.message);
      }
    }, [])
  );

  if (!connectionError) {
    return children;
  }

  const isMissingKey = connectionError.includes("LIVEBLOCKS_SECRET_KEY");

  return (
    <ErrorScreen
      label={isMissingKey ? "Configuration error" : "Authentication failed"}
      onRetry={() => {
        setConnectionError(null);
        room.reconnect();
      }}
      title={
        isMissingKey
          ? "The Liveblocks secret key is missing."
          : "Liveblocks refused the connection."
      }
    >
      {isMissingKey ? (
        <>
          Add <code>LIVEBLOCKS_SECRET_KEY=sk_…</code> to <code>.env.local</code>{" "}
          and restart <code>npm run dev</code>.
        </>
      ) : (
        <>
          Check that <code>LIVEBLOCKS_SECRET_KEY</code> in{" "}
          <code>.env.local</code> is a valid secret key for your Liveblocks
          project, then try again.
        </>
      )}
    </ErrorScreen>
  );
}

function ErrorScreen({
  children,
  label,
  onRetry,
  title,
}: PropsWithChildren<{ label: string; onRetry: () => void; title: string }>) {
  return (
    <div className="error" role="alert">
      <div className="error-card">
        <p className="error-label">{label}</p>
        <h1>{title}</h1>
        <p>{children}</p>
        <button onClick={onRetry} type="button">
          Try again
        </button>
      </div>
    </div>
  );
}

function useReviewRoomId() {
  const params = useSearchParams();
  const reviewId = params?.get("reviewId");

  return useMemo(
    () => `limitless:case-study:${reviewId || "default"}`,
    [reviewId]
  );
}
