import type { IFetcher, ISubmitter, UTxO } from "@meshsdk/core";

/**
 * Shape of the CIP-57 blueprint produced by the on-chain `aiken build`. Only
 * the fields this library reads are named; the index signature tolerates the
 * many other fields a real plutus.json carries.
 */
export type Blueprint = {
  validators: { title: string; compiledCode: string; [key: string]: unknown }[];
  [key: string]: unknown;
};

/** A chain provider is both the fetcher and the submitter Mesh expects. */
export type ChainProvider = IFetcher & ISubmitter;

/**
 * The Settings instance the streams are bound to: the settings NFT
 * (policy id + hex token name) and the address of the UTxO holding it.
 */
export type SettingsRef = {
  policyId: string;
  tokenName: string;
  address: string;
};

// Aiken prefixes validator titles with their module name, e.g.
// "stream.stream.spend". Match on the "<validator>.<purpose>" suffix so the
// lookup is independent of the module (file) name.
export function findValidator(blueprint: Blueprint | null, suffix: string): string {
  if (blueprint === null) {
    throw new Error(
      "No blueprint was bundled into this build. Build the on-chain component " +
        "(its `just build` writes ../blueprint/plutus.json), then run the " +
        "off-chain `just build`.",
    );
  }
  const validator = blueprint.validators.find(
    (item) => item.title === suffix || item.title.endsWith(`.${suffix}`),
  );
  if (!validator) {
    const known = blueprint.validators.map((item) => item.title).join(", ");
    throw new Error(`Validator "${suffix}" not found in blueprint. Available: ${known}`);
  }
  return validator.compiledCode;
}

/** The UTxO holding the settings NFT, or undefined if it isn't on chain. */
export async function findSettingsUtxo(
  fetcher: IFetcher,
  settings: SettingsRef,
): Promise<UTxO | undefined> {
  const utxos = await fetcher.fetchAddressUTxOs(
    settings.address,
    settings.policyId + settings.tokenName,
  );
  return utxos.find((utxo) => utxo.output.plutusData !== undefined);
}
