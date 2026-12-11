import { expect, test } from "@playwright/test";

test("las páginas de contraseña y la 404 responden", async ({ page }) => {
  const pages = [
    ["/forgot-password", /Reset your password/i],
    ["/es/forgot-password", /Recuperar contraseña/i],
    ["/reset-password", /Choose a new password/i],
    ["/change-password", /Change your password/i],
    ["/es/change-password", /Cambiar contraseña/i],
  ] as const;

  for (const [path, heading] of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }

  await page.goto("/ruta-inexistente");
  await expect(page.getByRole("heading", { level: 1, name: /Page not found/i })).toBeVisible();

  await page.goto("/es/404");
  await expect(
    page.getByRole("heading", { level: 1, name: /Página no encontrada/i }),
  ).toBeVisible();
});
