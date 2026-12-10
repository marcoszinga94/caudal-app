import type { Page } from "@playwright/test";

// Wallet CIP-30 falsa: evita Lace real y cualquier llamada a la red.
export const WALLET_ADDRESS =
  "addr_test1qqpn9zjta4exledyz54y4rtrnt2yyqe8m74p4ufe2j6043mjh3tz4ce7rtlw5chykgt4h6qpw4llmvk44nsxq6uq87uq5ysw33";

export const MNEMONIC =
  "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

export async function installFakeWallet(page: Page): Promise<void> {
  await page.addInitScript((address: string) => {
    const api = {
      getNetworkId: async () => 0,
      getChangeAddress: async () => address,
      getUsedAddresses: async () => [address],
      getUnusedAddresses: async () => [],
      getUtxos: async () => [],
      getCollateral: async () => [],
      getBalance: async () => "0",
      getExtensions: async () => [],
      getRewardAddresses: async () => [],
      signTx: async () => "",
      signData: async () => ({ signature: "", key: "" }),
      submitTx: async () => "",
    };

    const cardano = (window as unknown as { cardano?: Record<string, unknown> }).cardano ?? {};
    (window as unknown as { cardano: Record<string, unknown> }).cardano = {
      ...cardano,
      lace: {
        // Mesh resuelve la wallet por la clave de `window.cardano`, no por `name`.
        name: "lace",
        icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=",
        apiVersion: "1.0.0",
        enable: async () => api,
      },
    };
  }, WALLET_ADDRESS);
}
