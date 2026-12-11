import { expect, test } from "@playwright/test";

test.describe("landing", () => {
  test("sirve inglés por defecto y enlaza a la versión en español", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Your salary unlocks second by second",
    );
    const cta = page.getByRole("link", { name: "Open the app" }).first();
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute("href", "/app");
    await expect(page.getByText("Per-second payments on Cardano").first()).toBeVisible();

    const switcher = page.locator('a[aria-label="View this page in Spanish"]').first();
    await expect(switcher).toBeAttached();
    await expect(switcher).toHaveAttribute("href", "/es");
  });

  test("la versión en español mantiene el contenido formal", async ({ page }) => {
    await page.goto("/es");

    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "El sueldo se libera segundo a segundo",
    );
    await expect(page.getByRole("link", { name: "Abrir la aplicación" }).first()).toBeVisible();

    const switcher = page.locator('a[hreflang="en"]').first();
    await expect(switcher).toBeAttached();
    await expect(switcher).toHaveAttribute("href", "/");
  });

  test("navega a las secciones desde el menú de escritorio", async ({ page }) => {
    await page.goto("/");
    const viewport = page.viewportSize();

    if ((viewport?.width ?? 0) < 640) {
      // En mobile el menú vive en el panel desplegable: lo cubre el test de abajo.
      test.skip();
      return;
    }

    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "How it works" })).toBeVisible();
    await nav.getByRole("link", { name: "Security" }).click();
    await expect(page.locator("#seguridad")).toBeInViewport();
  });

  test("el menú móvil se abre y se cierra", async ({ page }) => {
    await page.goto("/");

    if ((page.viewportSize()?.width ?? 0) >= 640) {
      test.skip();
      return;
    }

    const toggle = page.getByRole("button", { name: "Open menu" });
    await expect(toggle).toBeVisible();
    await toggle.click();

    const panel = page.locator("#mobile-menu");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("link", { name: "FAQ" })).toBeVisible();
    await expect(panel.getByRole("link", { name: "View this page in Spanish" })).toBeVisible();

    await page.getByRole("button", { name: "Close menu" }).click();
    await expect(panel).toBeHidden();
  });

  test("las preguntas frecuentes despliegan la respuesta", async ({ page }) => {
    await page.goto("/");
    const faq = page.locator("details").filter({ hasText: "Can the same amount be claimed twice?" });
    await expect(faq).toBeVisible();

    const answer = faq.getByText("No. Every claim rewrites the stream state", {
      exact: false,
    });
    await expect(answer).toBeHidden();
    await faq.locator("summary").click();
    await expect(answer).toBeVisible();
  });

  test("el hero monta el campo de partículas y la card reacciona al puntero", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-flow-canvas]")).toBeAttached();

    if ((page.viewportSize()?.width ?? 0) < 640) {
      // En mobile el tilt está desactivado a propósito.
      test.skip();
      return;
    }

    const card = page.locator("[data-tilt-card]");
    const box = await card.boundingBox();
    expect(box).not.toBeNull();
    if (!box) return;

    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.3);

    await expect
      .poll(() => card.evaluate((element) => (element as HTMLElement).style.transform))
      .toContain("rotate");
  });

  test("la barra de progreso crece y el hero hace parallax al scrollear", async ({ page }) => {
    await page.goto("/");
    const bar = page.locator("[data-scroll-progress]");
    await expect(bar).toBeAttached();

    const before = await bar.evaluate((element) => getComputedStyle(element).transform);

    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = "auto";
      window.scrollTo(0, 600);
    });

    await expect
      .poll(() => bar.evaluate((element) => getComputedStyle(element).transform))
      .not.toBe(before);

    await expect
      .poll(() =>
        page
          .locator("[data-hero-copy]")
          .evaluate((element) => (element as HTMLElement).style.transform),
      )
      .toContain("translate3d");
  });

  test.describe("con reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("el hero no aplica parallax", async ({ page }) => {
      await page.goto("/");
      await page.evaluate(() => {
        document.documentElement.style.scrollBehavior = "auto";
        window.scrollTo(0, 600);
      });
      await page.waitForTimeout(200);

      const transform = await page
        .locator("[data-hero-copy]")
        .evaluate((element) => (element as HTMLElement).style.transform);

      expect(transform).toBe("");
    });
  });

  test("no desborda horizontalmente", async ({ page }) => {
    for (const path of ["/", "/es"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, path).toBeLessThanOrEqual(1);
    }
  });
});
