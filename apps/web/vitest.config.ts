import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    pool: "threads",
    maxWorkers: 1,
    testTimeout: 15_000,
    setupFiles: ["./vitest.setup.ts"],
  },
});

