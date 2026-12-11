import { expect, test } from "@playwright/test";

test("las páginas de contraseña y la 404 responden", async ({ page }) => {
  const pages = [
    ["/en/forgot-password", /Reset your password/i],
    ["/forgot-password", /Recuperar contraseña/i],
    ["/en/reset-password", /Choose a new password/i],
    ["/en/change-password", /Change your password/i],
    ["/change-password", /Cambiar contraseña/i],
  ] as const;

  for (const [path, heading] of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }

  await page.goto("/ruta-inexistente");
  await expect(
    page.getByRole("heading", { level: 1, name: /Página no encontrada/i }),
  ).toBeVisible();

  await page.goto("/en/404");
  await expect(page.getByRole("heading", { level: 1, name: /Page not found/i })).toBeVisible();
});
