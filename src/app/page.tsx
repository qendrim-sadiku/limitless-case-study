"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { RoomProvider } from "@liveblocks/react/suspense";
import { Loading } from "../components/Loading";
import { ClientSideSuspense } from "@liveblocks/react";
import { ErrorBoundary } from "react-error-boundary";
import { CommentsCanvas } from "../components/CommentsCanvas";

export default function Page() {
  const roomId = useReviewRoomId();

  return (
    <RoomProvider id={roomId} initialPresence={{ cursor: null }}>
      <ErrorBoundary
        fallbackRender={({ resetErrorBoundary }) => (
          <div className="error" role="alert">
            <div className="error-card">
              <p className="error-label">Connection error</p>
              <h1>We couldn&apos;t open this review.</h1>
              <p>
                Check the Liveblocks configuration and your network connection,
                then try again.
              </p>
              <button onClick={resetErrorBoundary} type="button">
                Try again
              </button>
            </div>
          </div>
        )}
      >
        <ClientSideSuspense fallback={<Loading />}>
          <CommentsCanvas />
        </ClientSideSuspense>
      </ErrorBoundary>
    </RoomProvider>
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
