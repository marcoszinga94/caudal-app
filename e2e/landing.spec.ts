import { expect, test } from "@playwright/test";

test.describe("landing", () => {
  test("muestra el hero y el CTA a la app", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "El sueldo se suelta segundo a segundo",
    );
    const cta = page.getByRole("link", { name: "Abrir la app" }).first();
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute("href", "/app");
    await expect(page.getByText("Pagos por segundo sobre Cardano").first()).toBeVisible();
  });

  test("navega a las secciones desde el menú de escritorio", async ({ page }) => {
    await page.goto("/");
    const viewport = page.viewportSize();

    if ((viewport?.width ?? 0) < 640) {
      // En mobile el menú vive en el panel desplegable: lo cubre el test de abajo.
      test.skip();
      return;
    }

    const nav = page.getByRole("navigation", { name: "Principal" });
    await expect(nav.getByRole("link", { name: "Cómo funciona" })).toBeVisible();
    await nav.getByRole("link", { name: "Seguridad" }).click();
    await expect(page.locator("#seguridad")).toBeInViewport();
  });

  test("el menú móvil se abre y se cierra", async ({ page }) => {
    await page.goto("/");

    if ((page.viewportSize()?.width ?? 0) >= 640) {
      test.skip();
      return;
    }

    const toggle = page.getByRole("button", { name: "Abrir menú" });
    await expect(toggle).toBeVisible();
    await toggle.click();

    const panel = page.locator("#mobile-menu");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("link", { name: "Preguntas" })).toBeVisible();

    await page.getByRole("button", { name: "Cerrar menú" }).click();
    await expect(panel).toBeHidden();
  });

  test("las preguntas frecuentes despliegan la respuesta", async ({ page }) => {
    await page.goto("/");
    const faq = page.locator("details").filter({ hasText: "¿Se puede cobrar dos veces lo mismo?" });
    await expect(faq).toBeVisible();

    const answer = faq.getByText("No. Cada cobro reescribe el estado del stream", {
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
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
