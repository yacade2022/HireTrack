import "dotenv/config";
import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads .env itself and no longer takes the URL from schema.prisma:
// the CLI (migrate, studio, seed) gets its connection from here.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations need a direct connection: they take advisory locks, which a transaction-mode
    // pooler (Neon's pooled URL, PgBouncer) does not support. The app itself keeps using the
    // pooled DATABASE_URL. Locally both are the same, so DIRECT_URL is optional.
    // DATABASE_URL_UNPOOLED is the name set by the Neon integration on Vercel.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
  },
});
