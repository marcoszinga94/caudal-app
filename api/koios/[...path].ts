import {
  createKoiosHandlers,
  koiosBaseUrlForNetwork,
  type KoiosNetwork,
} from "../../src/lib/api/koiosProxy.js";

// Vercel detecta este handler y sirve `/api/koios/*`. El upstream se elige en
// runtime: preprod por defecto y mainnet solo con el flag explícito.
const env = (
  globalThis as { process?: { env?: Record<string, string | undefined> } }
).process?.env ?? {};

const requestedNetwork = (env.PUBLIC_NETWORK ?? "preprod").toLowerCase();
const mainnetEnabled = (env.PUBLIC_MAINNET_ENABLED ?? "false").toLowerCase() === "true";
const network: KoiosNetwork =
  requestedNetwork === "mainnet" && mainnetEnabled ? "mainnet" : "preprod";

const handlers = createKoiosHandlers({
  baseUrl: koiosBaseUrlForNetwork(network),
});

export const GET = handlers.GET;
export const POST = handlers.POST;
