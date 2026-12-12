import { expect, test } from "@playwright/test";

import { MNEMONIC } from "./wallet";

// Dirección de preprod de los fixtures. La nómina no firma ni envía nada.
const EMPLOYEE_ADDRESS =
  "addr_test1qqpn9zjta4exledyz54y4rtrnt2yyqe8m74p4ufe2j6043mjh3tz4ce7rtlw5chykgt4h6qpw4llmvk44nsxq6uq87uq5ysw33";
const SECOND_EMPLOYEE_ADDRESS =
  "addr_test1qrss5g6er22macl2wqprnc3an69p9q8dgmdfhqdh3mglq3ggkrmsdcehk5py79tm48hm3ggjw97nj76y9yerr6lyf0nsmvzwq5";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/koios/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
});

test("la empresa importa el equipo desde un CSV sin crear streams", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/en/app");

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByPlaceholder("Admin, Company, Employee").fill("Company local");
  await page.getByPlaceholder("twelve or twenty-four words separated by spaces").fill(MNEMONIC);
  await page.getByRole("checkbox", { name: /Preprod test account/i }).check();
  await page.getByRole("button", { name: "Add account" }).click();
  await page.getByRole("button", { name: "Company local", exact: true }).click();

  await expect(page.getByRole("heading", { name: "How will you use this account?" })).toBeVisible();
  await page.getByRole("button", { name: /To pay/ }).click();

  await expect(page.getByRole("heading", { name: "Open a stream" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole("heading", { name: "Company overview" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Team" })).toBeVisible();
  await expect(page.getByText("Local team only.")).toBeVisible();

  const csv = [
    "name,address,amount_ada,days",
    `Ana,${EMPLOYEE_ADDRESS},600,30`,
    `Juan,${EMPLOYEE_ADDRESS},450,15`,
  ].join("\n");
  await page.locator('input[type="file"]').setInputFiles({
    name: "team.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });

  await expect(page.getByRole("heading", { name: "Preview" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Import 1 member" })).toBeEnabled();
  await page.getByRole("button", { name: "Import 1 member" }).click();

  await expect(page.getByText("1 member imported.")).toBeVisible();
  await expect(page.getByText("Ana", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "1 member", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Open a stream" })).toBeVisible();

  // Pegado desde Excel/Sheets: TSV sin cabecera; se asume name,address,amount_ada,days.
  await page.getByRole("button", { name: "Paste data" }).click();
  await page
    .getByRole("textbox", { name: "Paste data" })
    .fill(`Juan\t${SECOND_EMPLOYEE_ADDRESS}\t450\t15`);
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText(/No header detected/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Import 1 member" })).toBeEnabled();
  await page.getByRole("button", { name: "Import 1 member" }).click();

  await expect(page.getByText("Juan", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "2 members", exact: true })).toBeVisible();
  await expect(page.getByText("1,500.00 ADA").filter({ visible: true }).first()).toBeVisible();

  await page
    .getByRole("button", { name: "Use Ana to open a stream" })
    .filter({ visible: true })
    .click();
  await expect(page.getByPlaceholder("addr_test1…")).toHaveValue(EMPLOYEE_ADDRESS);
});
