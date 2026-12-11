import { defineConfig, devices } from "@playwright/test";

// Puerto propio para no reutilizar un dev server ajeno que ya use 4321.
const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 4322);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
    // Los tests corren en inglés; el sitio redirige a /es si no hay preferencia.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://localhost:${PORT}`,
          localStorage: [{ name: "caudal:locale", value: "en" }],
        },
      ],
    },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // Astro se auto-fondea a background cuando detecta un agente; para que
    // Playwright pueda esperar el proceso, se fuerza el modo foreground.
    command: `npm run dev -- --port ${PORT}`,
    // Env determinista: los tests no dependen del `.env` local ni de preprod.
    env: {
      ASTRO_DEV_BACKGROUND: "1",
      PUBLIC_PROVIDER: "koios",
      PUBLIC_KOIOS_URL: "/api/koios",
      PUBLIC_SETTINGS_POLICY_ID: "b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce",
      PUBLIC_SETTINGS_TOKEN_NAME: "settings",
      PUBLIC_SETTINGS_ADDRESS: "addr_test1wzcjau8caxyx7t5f2tp8kxlz6tkgfgj96la0z60ajwmh8nsd074lg",
      PUBLIC_TREASURY_ADDRESS:
        "addr_test1qrgyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca28f5730ntrmweutnz5ztaa36z9p0fhgvfj3wy500glw2v5swe0gqf",
      PUBLIC_CREATE_FEE_BPS: "75",
      // La wallet falsa de los tests también es admin.
      PUBLIC_ADMIN_ADDRESSES:
        "addr_test1qqpn9zjta4exledyz54y4rtrnt2yyqe8m74p4ufe2j6043mjh3tz4ce7rtlw5chykgt4h6qpw4llmvk44nsxq6uq87uq5ysw33",
    },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
