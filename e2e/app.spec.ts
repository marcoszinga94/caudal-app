import { expect, test, type Page } from "@playwright/test";

// Wallet CIP-30 falsa: evita Lace real y cualquier llamada a la red.
const WALLET_ADDRESS =
  "addr_test1qqpn9zjta4exledyz54y4rtrnt2yyqe8m74p4ufe2j6043mjh3tz4ce7rtlw5chykgt4h6qpw4llmvk44nsxq6uq87uq5ysw33";

const MNEMONIC =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

async function installFakeWallet(page: Page): Promise<void> {
  await page.addInitScript((address: string) => {
    const api = {
      getNetworkId: async () => 0,
      getChangeAddress: async () => address,
      getUsedAddresses: async () => [address],
      getUnusedAddresses: async () => [],
      getUtxos: async () => [],
      getCollateral: async () => [],
      getBalance: async () => "0",
      getExtensions: async () => [],
      getRewardAddresses: async () => [],
      signTx: async () => "",
      signData: async () => ({ signature: "", key: "" }),
      submitTx: async () => "",
    };

    const cardano = (window as unknown as { cardano?: Record<string, unknown> }).cardano ?? {};
    (window as unknown as { cardano: Record<string, unknown> }).cardano = {
      ...cardano,
      lace: {
        // Mesh resuelve la wallet por la clave de `window.cardano`, no por `name`.
        name: "lace",
        icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=",
        apiVersion: "1.0.0",
        enable: async () => api,
      },
    };
  }, WALLET_ADDRESS);
}

test.beforeEach(async ({ page }) => {
  await installFakeWallet(page);
  // Toda lectura de cadena responde vacío: no se toca preprod.
  await page.route("**/api/koios/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
});

test("la app muestra el login con la wallet instalada", async ({ page }) => {
  await page.goto("/app");

  await expect(page.getByRole("heading", { name: "Entrá con tu wallet" })).toBeVisible();
  await expect(page.getByRole("button", { name: /lace/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cuentas en este navegador" })).toBeVisible();
});

test("conecta la wallet y muestra los permisos derivados", async ({ page }) => {
  await page.goto("/app");

  await page.getByRole("button", { name: /lace/i }).click();

  await expect(page.getByText("Disponible ahora")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Roles" })).toContainText("Empresa");
  await expect(page.getByRole("heading", { name: "Abrir un stream" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Panel del protocolo" })).toHaveCount(0);
});

test("agrega una cuenta de prueba al navegador", async ({ page }) => {
  await page.goto("/app");

  await page.getByRole("button", { name: "Agregar", exact: true }).click();
  await page.getByPlaceholder("Admin, Empresa, Trabajador").fill("Admin local");
  await page
    .getByPlaceholder("doce o veinticuatro palabras separadas por espacios")
    .fill(MNEMONIC);
  await page.getByRole("button", { name: "Agregar cuenta" }).click();

  await expect(page.getByRole("button", { name: "Admin local", exact: true })).toBeVisible();
  await expect(page.getByText("Todavía no agregaste ninguna.")).toBeHidden();
});

test("entra con una cuenta de prueba sin wallet externa", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/app");

  await page.getByRole("button", { name: "Agregar", exact: true }).click();
  await page.getByPlaceholder("Admin, Empresa, Trabajador").fill("Trabajador local");
  await page
    .getByPlaceholder("doce o veinticuatro palabras separadas por espacios")
    .fill(MNEMONIC);
  await page.getByRole("button", { name: "Agregar cuenta" }).click();
  await page.getByRole("button", { name: "Trabajador local", exact: true }).click();

  await expect(page.getByText("Disponible ahora")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("navigation", { name: "Roles" })).toContainText("Empresa");

  await page.getByRole("button", { name: "Salir de la wallet" }).click();
  await expect(page.getByRole("heading", { name: "Entrá con tu wallet" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Trabajador local", exact: true })).toBeVisible();
});
