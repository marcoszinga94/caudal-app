import { expect, test, type Locator } from "@playwright/test";

import { installFakeWallet } from "./wallet";

const SETTINGS_ADDRESS = "addr_test1wzcjau8caxyx7t5f2tp8kxlz6tkgfgj96la0z60ajwmh8nsd074lg";
const TREASURY_ADDRESS =
  "addr_test1qrgyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca28f5730ntrmweutnz5ztaa36z9p0fhgvfj3wy500glw2v5swe0gqf";
const TX_HASH = "ab".repeat(32);
const NFT_POLICY_ID = "3e9417c5a218e2fde20a358093a7d603fda88f70708d5a337403bce2";
const STREAM_RECEIPT = "5fcc45861600f73e27ef1f249124592802c21f10d3c732267330a4c6204d4e96";

// Constr 0 [sender, recipient, total, start, end, withdrawn, seed_tx, seed_index].
const STREAM_DATUM =
  "d8799f581ce10a23591a95bee3ea700239e23d9e8a1280ed46da9b81b78ed1f045581c03328a4bed726fe5a4152a4a8d639ad4420327dfaa1af13954b4fac71a23c346001b000001a261e656181b000001a2fc651e18005820efefefefefefefefefefefefefefefefefefefefefefefefefefefefefefefef00ff";

// En mobile el scroll automático deja el botón debajo del encabezado; lo
// centramos antes de hacer click.
async function clickCentered(locator: Locator): Promise<void> {
  await locator.evaluate((element) => {
    (element as HTMLElement).scrollIntoView({ block: "center", inline: "center" });
  });
  await locator.click();
}

const streamOutput = {
  tx_hash: TX_HASH,
  tx_index: 0,
  payment_addr: { bech32: "addr_test1wzz52v7m6fnyu6xxu39rv2408aegsfruyj590u7qq2nan7sl69vhx" },
  value: "600000000",
  asset_list: [{ policy_id: NFT_POLICY_ID, asset_name: STREAM_RECEIPT, quantity: "1" }],
  datum_hash: null,
  inline_datum: { bytes: STREAM_DATUM },
  reference_script: null,
};

const treasuryOutput = {
  tx_hash: TX_HASH,
  tx_index: 1,
  payment_addr: { bech32: TREASURY_ADDRESS },
  value: "4500000",
  asset_list: [],
  datum_hash: null,
  inline_datum: null,
  reference_script: null,
};

test.beforeEach(async ({ page }) => {
  await installFakeWallet(page);
  await page.route("**/api/koios/**", async (route) => {
    const url = route.request().url();
    const body = (route.request().postDataJSON() ?? {}) as {
      _addresses?: string[];
      _assets?: boolean;
    };

    if (url.includes("/address_info")) {
      if (body._addresses?.includes(SETTINGS_ADDRESS)) return route.fulfill({ json: [] });
      return route.fulfill({
        json: [{ address: body._addresses?.[0] ?? "", utxo_set: [streamOutput] }],
      });
    }

    if (url.includes("/address_txs")) {
      return route.fulfill({ json: [{ tx_hash: TX_HASH }] });
    }

    if (url.includes("/tx_info")) {
      if (body._assets) {
        return route.fulfill({
          json: [{ tx_hash: TX_HASH, outputs: [streamOutput, treasuryOutput] }],
        });
      }
      return route.fulfill({
        json: [
          {
            tx_hash: TX_HASH,
            block_hash: "bb".repeat(32),
            tx_block_index: 0,
            deposit: 0,
            fee: 200000,
            invalid_before: null,
            invalid_after: null,
            absolute_slot: 141253000,
            tx_size: 300,
          },
        ],
      });
    }

    return route.fulfill({ json: [] });
  });
});

test("el admin ve empresas, trabajadores y actividad", async ({ page }) => {
  await page.goto("/es/app");
  await page.getByRole("button", { name: "lace", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Administración" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole("tab", { name: /Empresas \(1\)/ })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Trabajadores \(1\)/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ver trabajadores (1)" })).toBeVisible();

  await clickCentered(page.getByRole("button", { name: "Ver trabajadores (1)" }));
  await expect(page.getByRole("columnheader", { name: "Trabajador" })).toBeVisible();
  await expect(page.getByText("03328a4b…fac7").first()).toBeVisible();

  await clickCentered(page.getByRole("tab", { name: "Actividad" }));
  await expect(page.getByText("Apertura")).toBeVisible();
  await expect(page.getByText("4,50 ADA").first()).toBeVisible();
  await expect(
    page.getByRole("link", { name: `Ver transacción ${TX_HASH} en Cardanoscan` }),
  ).toHaveAttribute("href", `https://preprod.cardanoscan.io/transaction/${TX_HASH}`);
});

test("el admin puede ponerle un alias a una empresa", async ({ page }) => {
  await page.goto("/es/app");
  await page.getByRole("button", { name: "lace", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Administración" })).toBeVisible({
    timeout: 20_000,
  });

  await clickCentered(page.getByRole("button", { name: "Editar alias de e10a2359…f045" }));
  await page.getByRole("textbox", { name: "Alias para e10a2359…f045" }).fill("Acme");
  await clickCentered(page.getByRole("button", { name: "Guardar alias" }));

  await expect(page.getByText("Acme")).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Alias guardado en este navegador.");
  await expect(
    page.getByText("e10a23591a95bee3ea700239e23d9e8a1280ed46da9b81b78ed1f045"),
  ).toBeVisible();
});

test("sin streams el panel muestra el estado vacío", async ({ page }) => {
  await page.unroute("**/api/koios/**");
  await page.route("**/api/koios/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );

  await page.goto("/es/app");
  await page.getByRole("button", { name: "lace", exact: true }).click();

  // La wallet de prueba es admin: el dashboard aparece sin elegir rol.
  await expect(page.getByRole("heading", { name: "Administración" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText("No hay empresas con streams en el script.")).toBeVisible();
});
