import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("landing y app sin violaciones graves de accesibilidad", async ({ page }) => {
  for (const path of ["/", "/app", "/docs", "/passport"]) {
    await page.goto(path);
    await page.waitForTimeout(1_200);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const blocking = results.violations.filter(
      (violation) => violation.impact === "critical" || violation.impact === "serious",
    );
    expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
  }
});
