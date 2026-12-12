import { MeshWallet, deserializeAddress } from "@meshsdk/core";
import { expect, test } from "@playwright/test";

import { canonicalize } from "../src/lib/passport/canonical";

// Script y policy derivados del entorno determinista de Playwright
// (`playwright.config.ts`: Settings, treasury y fee 75 bps de preprod).
const SCRIPT_ADDRESS = "addr_test1wzxvu4l67grfvgmjexwmvgsd3jl6u9rfkz2l7jp45jtts0gmhlp48";
const RECEIPT_POLICY = "6a3fc04e6579a224c1711696e60fa4cefe154396f3f569c5fe52aa39";
const SNAPSHOT = Date.UTC(2026, 11, 11, 12, 0, 0);

type Envelope = {
  payload: {
    type: string;
    version: number;
    network: string;
    worker: { pkh: string; address: string };
    protocol: { scriptAddress: string; receiptPolicy: string };
    snapshotAt: string;
    metrics: Record<string, number | string | null>;
    sources: string[];
  };
  signature: { signature: string; key: string };
};

let envelope: Envelope;

test.beforeAll(async () => {
  const brewed = MeshWallet.brew();
  const words = Array.isArray(brewed) ? brewed : String(brewed).split(/\s+/);
  const wallet = new MeshWallet({ networkId: 0, key: { type: "mnemonic", words } });
  await wallet.init();
  const address = await wallet.getChangeAddress();
  const pkh = deserializeAddress(address).pubKeyHash ?? "";

  const payload: Envelope["payload"] = {
    type: "caudal.payroll.passport",
    version: 1,
    network: "preprod",
    worker: { pkh, address },
    protocol: { scriptAddress: SCRIPT_ADDRESS, receiptPolicy: RECEIPT_POLICY },
    snapshotAt: new Date(SNAPSHOT).toISOString(),
    metrics: {
      earnedLovelace: 0,
      settledLovelace: 0,
      claimableLovelace: 0,
      contractedLovelace: 0,
      streams: 0,
      activeStreams: 0,
      closedStreams: 0,
      employers: 0,
      firstPayroll: null,
      lastPayroll: null,
      daysCovered: 0,
      averageMonthlyLovelace: 0,
    },
    sources: [],
  };

  const signature = await wallet.signData(canonicalize(payload), address);
  envelope = { payload, signature };
});

test.beforeEach(async ({ page }) => {
  // El verificador no debe tocar Preprod en los tests. Sin streams ni
  // actividad, la recomputación también da ceros y coincide con el payload.
  await page.route("**/api/koios/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "[]" }),
  );
});

test("el verificador público carga en español e inglés", async ({ page }) => {
  await page.goto("/passport");
  await expect(
    page.getByRole("heading", { name: "Su historial de nómina, portable y verificable." }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Verificar un pasaporte" })).toBeVisible();

  await page.goto("/en/passport");
  await expect(
    page.getByRole("heading", { name: "Your payroll history, portable and verifiable." }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Verify a passport" })).toBeVisible();
});

test("rechaza un JSON inválido", async ({ page }) => {
  await page.goto("/passport");
  await page.getByRole("textbox").fill("{ not json");
  await page.getByRole("button", { name: "Verificar pasaporte" }).click();

  await expect(page.getByText("No se pudo leer el pasaporte.")).toBeVisible();
  await expect(page.getByText(/valid JSON/i)).toBeVisible();
});

test("acepta una firma válida y detecta una alteración", async ({ page }) => {
  await page.goto("/passport");
  await page.getByRole("textbox").fill(JSON.stringify(envelope));
  await page.getByRole("button", { name: "Verificar pasaporte" }).click();

  await expect(page.getByText("Firma CIP-30", { exact: true })).toBeVisible();
  await expect(page.getByText("coincide", { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Devengado")).toBeVisible();

  const tampered = JSON.parse(JSON.stringify(envelope)) as Envelope;
  tampered.payload.metrics.earnedLovelace = 1;
  await page.getByRole("textbox").fill(JSON.stringify(tampered));
  await page.getByRole("button", { name: "Verificar pasaporte" }).click();

  await expect(page.getByText("La firma no corresponde al contenido.")).toBeVisible();
});
