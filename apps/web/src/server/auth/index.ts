import { prisma } from "@workspace/db";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { admin, lastLoginMethod } from "better-auth/plugins";
import { after } from "next/server";
import { databaseHooks } from "./config/database-hooks";
import { emailAndPassword } from "./config/email-and-password";
import { emailVerification } from "./config/email-verification";
import { customSessionPlugin } from "./plugins/custom-session";
import { organizationPlugin } from "./plugins/organization";
import { stripePlugin } from "./plugins/stripe";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  trustedOrigins: [
    `https://${process.env.DOMAIN_NAME}`,
    `https://www.${process.env.DOMAIN_NAME}`,
  ],
  emailAndPassword,
  emailVerification,
  databaseHooks,
  rateLimit: {
    enabled: true,
    storage: "database",
    // Keys are matched against the path with the `/api/auth` base path stripped.
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/change-password": { window: 60, max: 3 },
      // The longest window here also sets how old a row in the shared rateLimit
      // table must be before Better Auth prunes it. The hourly widget and agent
      // counters of checkRateLimit live in that table, so keep one hour-long rule.
      "/send-verification-email": { window: 3600, max: 10 },
    },
  },
  session: {
    // Explicit 30-day window with a sliding refresh: any request older than
    // updateAge re-stamps the expiry, so active users stay signed in and only
    // genuinely idle sessions lapse. Without these, Better Auth falls back to a
    // 7-day default, which is shorter than we want for a dev tool.
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh expiry at most once per day
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
      strategy: "jwe",
    },
  },
  user: {
    changeEmail: {
      enabled: true,
    },
    deleteUser: {
      enabled: true,
    },
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["x-real-ip", "x-forwarded-for"],
      ipv6Subnet: 64,
    },
    backgroundTasks: {
      handler: (promise) => after(promise),
    },
  },
  plugins: [
    customSessionPlugin,
    admin(),
    organizationPlugin,
    stripePlugin,
    lastLoginMethod(),
    nextCookies(), // must be last plugin of the array
  ],
});
