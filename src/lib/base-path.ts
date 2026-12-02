// Optional sub-path prefix when the panel is served behind a reverse proxy. Empty by default.
export const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const at = (path: string) => `${BASE}${path}`;
// Read-only mode (no setup wizard), for a copy that gets its data from elsewhere.
export const REMOTE = process.env.NEXT_PUBLIC_REMOTE === "1";
