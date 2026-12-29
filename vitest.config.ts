import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: true,
    // .wt/ and .claude/worktrees/ hold full checkouts of this repo.
    exclude: [...configDefaults.exclude, ".wt/**", ".claude/worktrees/**"],
    setupFiles: ["./test/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "json", "html"],
      reportsDirectory: "coverage",
    },
  },
});
