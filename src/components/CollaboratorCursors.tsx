import { useOthers, useSelf } from "@liveblocks/react/suspense";
import { CSSProperties } from "react";
import { projectImageAnchor } from "../canvas";
import { getUserColor } from "../user-colors";
import { CanvasLayout, CanvasView } from "../useCanvasViewport";

/**
 * Lives in its own component so that other people's cursor movement (many
 * presence updates per second) only re-renders the cursors, not the canvas
 * and every comment thread.
 */
export function CollaboratorCursors({
  layout,
  view,
}: {
  layout: CanvasLayout;
  view: CanvasView;
}) {
  const others = useOthers();
  const currentUserId = useSelf((me) => me.id);

  return (
    <div aria-hidden className="collaborator-cursors">
      {others.map((other) => {
        const cursor = other.presence.cursor;
        if (!cursor || other.id === currentUserId) {
          return null;
        }

        const position =
          cursor.space === "image"
            ? projectImageAnchor(cursor, {
                ...layout,
                panX: view.pan.x,
                panY: view.pan.y,
                zoom: view.zoom,
              })
            : {
                x: cursor.x * layout.viewportWidth,
                y: cursor.y * layout.viewportHeight,
              };
        const userId = other.id || `connection-${other.connectionId}`;
        const color = getUserColor(userId);

        return (
          <div
            className="collaborator-cursor"
            data-space={cursor.space}
            data-testid="collaborator-cursor"
            key={other.connectionId}
            style={
              {
                "--cursor-color": color.accent,
                left: position.x,
                top: position.y,
              } as CSSProperties
            }
          >
            <svg aria-hidden viewBox="0 0 24 30">
              <path d="M2.1 2.3 21 15.1l-8.1 1.7-4.5 7.5z" />
            </svg>
            <span>{other.info?.name || "Collaborator"}</span>
          </div>
        );
      })}
    </div>
  );
}
