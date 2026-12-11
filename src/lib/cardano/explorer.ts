import { config, type Network } from "./config";

// Enlaces al explorer de la red configurada: preprod y mainnet usan hosts
// distintos, así que no se puede hardcodear uno solo.

const EXPLORER_HOST: Record<Network, string> = {
  preprod: "preprod.cardanoscan.io",
  mainnet: "cardanoscan.io",
};

export function explorerTxUrl(txHash: string, network: Network = config.network): string {
  return `https://${EXPLORER_HOST[network]}/transaction/${txHash}`;
}
