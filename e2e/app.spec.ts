import { expect, test } from "@playwright/test";

import { installFakeWallet, MNEMONIC } from "./wallet";

test.beforeEach(async ({ page }) => {
  await installFakeWallet(page);
  // Toda lectura de cadena responde vacío: no se toca preprod.
  await page.route("**/api/koios/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
});

test("la app muestra el login con la wallet instalada", async ({ page }) => {
  await page.goto("/en/app");

  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Sign in with your wallet" })).toBeVisible();
  await expect(page.getByRole("button", { name: "lace", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Accounts in this browser" })).toBeVisible();
});

test("la app en español mantiene el registro formal", async ({ page }) => {
  await page.goto("/app");

  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("heading", { name: "Ingrese con su wallet" })).toBeVisible();
  await expect(page.locator('a[aria-label="Cambiar a inglés"]')).toHaveAttribute("href", "/en/app");
});

test("conecta la wallet y muestra los permisos derivados", async ({ page }) => {
  await page.goto("/en/app");

  await page.getByRole("button", { name: "lace", exact: true }).click();

  await expect(page.getByRole("navigation", { name: "Roles" })).toContainText("Admin");
  await expect(page.getByRole("navigation", { name: "Roles" })).not.toContainText("Company");
  await expect(page.getByRole("heading", { name: "Administration" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Open a stream" })).toHaveCount(0);
});

test("agrega una cuenta de prueba al navegador", async ({ page }) => {
  await page.goto("/en/app");

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByPlaceholder("Admin, Company, Employee").fill("Admin local");
  await page.getByPlaceholder("twelve or twenty-four words separated by spaces").fill(MNEMONIC);
  await page.getByRole("checkbox", { name: /Preprod test account/i }).check();
  await page.getByRole("button", { name: "Add account" }).click();

  await expect(page.getByRole("button", { name: "Admin local", exact: true })).toBeVisible();
  await expect(page.getByText("No accounts have been added yet.")).toBeHidden();
});

test("entra con una cuenta de prueba sin wallet externa", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/en/app");

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByPlaceholder("Admin, Company, Employee").fill("Trabajador local");
  await page.getByPlaceholder("twelve or twenty-four words separated by spaces").fill(MNEMONIC);
  await page.getByRole("checkbox", { name: /Preprod test account/i }).check();
  await page.getByRole("button", { name: "Add account" }).click();
  await page.getByRole("button", { name: "Trabajador local", exact: true }).click();

  await expect(page.getByRole("heading", { name: "How will you use this account?" })).toBeVisible();
  await page.getByRole("button", { name: /To collect/ }).click();

  await expect(page.getByText("Available now")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("navigation", { name: "Roles" })).toContainText("Employee");
  await expect(page.getByRole("navigation", { name: "Roles" })).not.toContainText("Company");
  await expect(page.getByRole("heading", { name: "Open a stream" })).toHaveCount(0);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in with your wallet" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Trabajador local", exact: true })).toBeVisible();
});
