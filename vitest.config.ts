import { cpus } from "node:os";
import { defineConfig } from "vitest/config";

const workers = Math.min(8, Math.max(1, cpus().length));

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["test/unit/**/*.test.ts"],
          environment: "node",
          setupFiles: ["test/support/setup.ts"],
          // A test that shells out to git and a converter needs more than the 5 s default.
          testTimeout: 20000,
          maxWorkers: workers,
        },
      },
      {
        test: {
          name: "integration",
          include: ["test/integration/**/*.test.ts"],
          environment: "node",
          setupFiles: ["test/support/setup.ts"],
          // A test that shells out to git and a converter needs more than the 5 s default.
          testTimeout: 20000,
          // Suites that touch the real filesystem get slower, not faster, with more workers.
          maxWorkers: 2,
        },
      },
    ],
  },
});
