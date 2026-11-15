import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src", import.meta.url));

/*
 * Two projects:
 * - unit: pure logic and request handling, no database, runs in a second (every commit);
 * - integration: services and repositories against a real PostgreSQL (TEST_DATABASE_URL),
 *   because the interesting bugs live in queries, transactions and constraints, which mocks
 *   would happily let through.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": src,
      // "server-only" throws outside a React Server Component build; in tests it is a no-op.
      "server-only": fileURLToPath(new URL("./test/empty-module.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // next-auth imports "next/server" without an extension, which Node's ESM resolver
    // refuses; inlining lets Vite resolve it like the Next.js bundler does.
    server: { deps: { inline: ["next-auth"] } },
    restoreMocks: true,
    unstubEnvs: true,
    coverage: {
      provider: "v8",
      include: ["src/lib/**", "src/schemas/**", "src/server/**"],
      exclude: ["src/**/*.test.ts", "src/generated/**"],
      reporter: ["text-summary", "html", "lcov"],
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
          exclude: ["src/**/*.int.test.ts"],
          // src/lib/env.ts validates at import; unit tests never open this connection.
          env: {
            DATABASE_URL: "postgresql://unit:unit@localhost:5432/unit",
            AUTH_SECRET: "unit-test-secret-unit-test-secret-0000",
            NODE_ENV: "test",
          },
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["src/**/*.int.test.ts"],
          globalSetup: ["test/integration-global-setup.ts"],
          setupFiles: ["test/integration-setup.ts"],
          // One database shared by every file: run files one after another.
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
