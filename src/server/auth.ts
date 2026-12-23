import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { APP_NAME } from "@/lib/utils";
import { db } from "./db";
import { appUrl, googleEnabled } from "./env";
import { sendMail } from "./mailer";
import { getGeneralSettings } from "./settings";

const field = (type: "string" | "date") => ({ type, required: false, input: false }) as const;

export const auth = betterAuth({
  appName: APP_NAME,
  baseURL: appUrl(),
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(db, { provider: "postgresql" }),
  user: {
    // input: false means these can never be set through the public sign-up API
    additionalFields: { role: field("string"), suspendedAt: field("date"), onboardedAt: field("date") },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    requireEmailVerification: process.env.REQUIRE_EMAIL_VERIFICATION === "true",
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) =>
      sendMail(user.email, "Reset your password", "Someone asked to reset your password. If it was not you, ignore this email. The link works for one hour.", { label: "Choose a new password", url }),
  },
  emailVerification: {
    sendOnSignUp: Boolean(process.env.SMTP_URL),
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) =>
      sendMail(user.email, "Confirm your email address", `Hello ${user.name}, please confirm this is your email address.`, { label: "Confirm email", url }),
  },
  socialProviders: googleEnabled()
    ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET! } }
    : {},
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  rateLimit: {
    // Off only for automated browser tests, which sign in many times from one address
    enabled: process.env.NODE_ENV === "production" && process.env.DISABLE_AUTH_RATE_LIMIT !== "true",
    storage: "database",
    window: 60,
    max: 60,
    // Phones on one school network share an address, so these are not set to single digits
    customRules: { "/sign-in/email": { window: 60, max: 15 }, "/sign-up/email": { window: 300, max: 40 }, "/request-password-reset": { window: 300, max: 5 } },
  },
  databaseHooks: {
    user: { create: { before: async (user) => ((await getGeneralSettings()).registrationOpen ? { data: user } : false) } },
    session: {
      create: {
        before: async (session) => {
          const user = await db.user.findUnique({ where: { id: session.userId }, select: { suspendedAt: true } });
          return user?.suspendedAt ? false : { data: session };
        },
      },
    },
  },
  plugins: [nextCookies()],
});
