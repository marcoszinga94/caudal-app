import { defineConfig } from "vitest/config";

// Keep the off-chain package isolated from the Astro/Vite config at the repo
// root: its tsconfig has no Astro extends, and its dependencies are installed
// in off-chain/node_modules (the CI off-chain job does not install the root).
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
