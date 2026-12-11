import { expect, test } from "@playwright/test";

// Test opt-in contra el sitio desplegado y Preprod. No firma ni envía nada.
//   PREPROD_LIVE=1 npx playwright test e2e/preprod-live.spec.ts --project=desktop
test.skip(!process.env.PREPROD_LIVE, "definí PREPROD_LIVE=1 para probar el deploy real");

test("la app desplegada lee Preprod en modo lectura", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("https://caudalapp.vercel.app/app");

  await page.getByRole("button", { name: "Agregar", exact: true }).click();
  await page.getByPlaceholder("Admin, Empresa, Trabajador").fill("Preprod read");
  await page
    .getByPlaceholder("doce o veinticuatro palabras separadas por espacios")
    .fill(
      "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    );
  await page.getByRole("checkbox", { name: /cuenta de prueba/i }).check();
  await page.getByRole("button", { name: "Agregar cuenta" }).click();

  await page.getByRole("button", { name: "Preprod read", exact: true }).click();
  await page.getByRole("button", { name: /Para cobrar/ }).click();

  await expect(page.getByRole("heading", { name: "Su cobro" })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByText("Disponible ahora")).toBeVisible();
});
