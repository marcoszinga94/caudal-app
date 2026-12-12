import { expect, test } from "@playwright/test";

const cases = [
  {
    path: "/en/docs",
    heading: "Everything you need to understand and try Caudal",
    mobileToc: "Open index",
    alternateHref: "/docs",
  },
  {
    path: "/docs",
    heading: "Todo lo necesario para entender y probar Caudal",
    mobileToc: "Abrir índice",
    alternateHref: "/en/docs",
  },
] as const;

test("la documentación pública renderiza y navega en ambos idiomas", async ({ page }) => {
  for (const item of cases) {
    await page.goto(item.path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(item.heading);
    await expect(page.locator("section[id]")).toHaveCount(13);
    await expect(
      page.locator(`a[href="${item.path}"][aria-current="page"]`).first(),
    ).toHaveAttribute("aria-current", "page");
    await expect(page.locator(`a[href="${item.alternateHref}"]`).first()).toHaveCount(1);

    const summary = page.locator("summary", { hasText: item.mobileToc });
    if (await summary.isVisible()) await summary.click();
    await expect(page.locator('a[href="#security"]:visible').first()).toBeVisible();
  }
});

test("la nav de la landing enlaza a la documentación", async ({ page }) => {
  await page.goto("/en");
  await expect(page.locator('a[href="/en/docs"]').first()).toHaveCount(1);
  await page.goto("/");
  await expect(page.locator('a[href="/docs"]').first()).toHaveCount(1);
});

test("la documentación no desborda en 16:9", async ({ page }) => {
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    for (const item of cases) {
      await page.goto(item.path);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(metrics.scrollWidth, `${item.path} ${viewport.width}`).toBeLessThanOrEqual(
        metrics.clientWidth,
      );
    }
  }
});
