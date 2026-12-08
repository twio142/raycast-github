import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Run away from UTC so a date that leaks the host's zone fails. Set here so the worker processes inherit it.
process.env.TZ = "America/Los_Angeles";

export default defineConfig({
  resolve: {
    // @raycast/api only works inside Raycast or Tinycast; tests use a small stub.
    alias: { "@raycast/api": fileURLToPath(new URL("./test/raycast-api-stub.ts", import.meta.url)) },
  },
  test: {
    include: ["test/**/*.test.ts"],
    env: { TZ: "America/Los_Angeles" },
  },
});
