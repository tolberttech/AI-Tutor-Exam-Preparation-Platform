import "server-only";

export const isProd = process.env.NODE_ENV === "production";
export const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
export const isDemo = () => process.env.DEMO_MODE === "true";
export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
