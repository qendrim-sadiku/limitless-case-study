declare global {
  interface Liveblocks {
    Presence: {
      cursor:
        | { space: "image"; x: number; y: number }
        | { space: "viewport"; x: number; y: number }
        | null;
    };
    // Custom user info set when authenticating with a secret key
    UserMeta: {
      id: string; // Accessible through `user.id`
      info: {
        name: string;
        avatar: string;
      }; // Accessible through `user.info`
    };
    // Custom metadata set on threads, for useThreads, useCreateThread, etc.
    ThreadMetadata: {
      // Normalized image coordinates in the range 0..1
      x: number;
      y: number;
      zIndex: number;
    };
  }
}

export {};
