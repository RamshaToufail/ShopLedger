// Vitest configuration.
//
// Pure unit tests (src/**/*.test.ts) run everywhere with no database — unchanged
// behavior. Integration tests (test/integration/*.test.ts) talk to a REAL
// PostgreSQL database and are SKIPPED unless SHOPLEDGER_TEST_DATABASE_URL is set.
// Point it at a THROWAWAY database only — the tests create and delete rows.
// See README.md ("Integration tests").
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@\/lib\/prisma$/,
        replacement: path.resolve(rootDir, "test/integration/prisma-test-client.ts"),
      },
      {
        find: /^@\/lib\/session$/,
        replacement: path.resolve(rootDir, "test/integration/session-stub.ts"),
      },
      { find: /^@\/(.*)$/, replacement: path.resolve(rootDir, "src/$1") },
    ],
  },
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    // Integration tests mutate one shared throwaway database — never parallelize
    // across files while that is the case.
    fileParallelism: false,
  },
});
