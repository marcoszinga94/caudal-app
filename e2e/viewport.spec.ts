import { expect, test } from "@playwright/test";

test("la app entra en una pantalla 16:9 sin scroll", async ({ page }) => {
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1920, height: 1080 },
  ]) {
    await page.setViewportSize(viewport);
    for (const path of ["/app", "/es/app"]) {
      await page.goto(path);
      await page.waitForTimeout(1_000);
      const metrics = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        clientHeight: document.documentElement.clientHeight,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(
        metrics.scrollHeight,
        `${path} ${viewport.width}x${viewport.height}`,
      ).toBeLessThanOrEqual(metrics.clientHeight);
      expect(
        metrics.scrollWidth,
        `${path} ${viewport.width}x${viewport.height}`,
      ).toBeLessThanOrEqual(metrics.clientWidth);
    }
  }
});
