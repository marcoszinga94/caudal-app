import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Tests deterministas: no leen el `.env` del proyecto. Los valores PUBLIC_*
// de prueba viven en `test.env` y el `envDir` apunta a un directorio vacío.
export default defineConfig({
  plugins: [react()],
  envDir: "src/test/env",
  envPrefix: ["PUBLIC_", "VITE_"],
  resolve: {
    alias: {
      events: "events/events.js",
      stream: "stream-browserify",
    },
  },
  test: {
    environment: "jsdom",
    environmentOptions: {
      jsdom: { url: "http://localhost:3000" },
    },
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: ["e2e/**", "node_modules/**", "dist/**"],
    setupFiles: ["src/test/setup.ts"],
    env: {
      PUBLIC_PROVIDER: "koios",
      PUBLIC_KOIOS_URL: "http://localhost:3000/api/koios",
      PUBLIC_SETTINGS_POLICY_ID: "b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce",
      PUBLIC_SETTINGS_TOKEN_NAME: "settings",
      PUBLIC_SETTINGS_ADDRESS: "addr_test1wzcjau8caxyx7t5f2tp8kxlz6tkgfgj96la0z60ajwmh8nsd074lg",
      PUBLIC_TREASURY_ADDRESS:
        "addr_test1qrgyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca28f5730ntrmweutnz5ztaa36z9p0fhgvfj3wy500glw2v5swe0gqf",
      PUBLIC_CREATE_FEE_BPS: "75",
      PUBLIC_ADMIN_ADDRESSES:
        "addr_test1qqpn9zjta4exledyz54y4rtrnt2yyqe8m74p4ufe2j6043mjh3tz4ce7rtlw5chykgt4h6qpw4llmvk44nsxq6uq87uq5ysw33",
    },
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts"],
      exclude: ["src/lib/cardano/blueprint.generated.ts"],
      reporter: ["text", "html"],
      thresholds: {
        lines: 60,
        functions: 60,
        statements: 60,
        branches: 50,
      },
    },
  },
});
