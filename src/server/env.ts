import "server-only";

export const isProd = process.env.NODE_ENV === "production";
/** Render supplies its own address, so a new deployment works before APP_URL is set. */
export const appUrl = () => (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/$/, "");
export const isDemo = () => process.env.DEMO_MODE === "true";
export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
