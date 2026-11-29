import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    // Module imports are much slower on WSL-mounted Windows drives (/mnt/*, 9p)
    // and cold CI runners; the first route-handler import can exceed 5 s.
    testTimeout: 30_000,
  },
});
