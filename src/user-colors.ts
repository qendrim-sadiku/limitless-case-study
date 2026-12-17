const USER_COLORS = [
  { accent: "#5b5cf0", tint: "#f2f2ff" },
  { accent: "#d84f7e", tint: "#fff1f6" },
  { accent: "#0f9f83", tint: "#edfbf7" },
  { accent: "#d97706", tint: "#fff7e8" },
  { accent: "#1683c7", tint: "#eef8ff" },
  { accent: "#8b5ac7", tint: "#f7f1ff" },
] as const;

export function getUserColor(userId: string) {
  let hash = 0;
  for (let index = 0; index < userId.length; index += 1) {
    hash = (hash * 31 + userId.charCodeAt(index)) >>> 0;
  }

  return USER_COLORS[hash % USER_COLORS.length];
}
