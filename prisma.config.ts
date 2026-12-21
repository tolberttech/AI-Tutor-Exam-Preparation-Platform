import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  // Empty string keeps `prisma generate` working in builds with no database.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
