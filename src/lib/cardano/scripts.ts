import {
  applyParamsToScript,
  builtinByteString,
  integer,
  resolveScriptHash,
  stringToHex,
  TxBuilder,
} from "@meshsdk/core";

import { config, NETWORK, treasuryPkh } from "./config";
import { blueprint } from "./blueprint.generated";

type Blueprint = {
  validators: { title: string; compiledCode: string }[];
};

export type StreamParams = {
  settingsPolicyId: string;
  settingsTokenName: string;
  feeBps: number;
  treasuryPkh: string;
  /** Comisión de creación (la cobra la policy, no el validador de stream). */
  createFeeBps: number;
};

export type StreamNftParams = {
  treasuryPkh: string;
  feeBps: number;
};

export type StreamNft = {
  /** CBOR de la policy con los parámetros aplicados. */
  code: string;
  /** Policy ID del NFT de recibo. */
  policyId: string;
};

export type StreamScript = {
  /** CBOR del validador con los parámetros aplicados. */
  code: string;
  /** Script hash (payment credential de la dirección). */
  hash: string;
  /** Dirección del script en preprod. */
  address: string;
  /** Policy ID del NFT de recibo que exige el validador. */
  nftPolicyId: string;
  /** CBOR de la policy de creación (para acuñar/quemar). */
  nftCode: string;
};

/** Los parámetros con los que se despliega el validador en preprod. */
export function paramsFromEnv(): StreamParams {
  return {
    settingsPolicyId: config.settingsPolicyId,
    settingsTokenName: config.settingsTokenName,
    // El fee por cobro quedó en 0: la comisión se cobra al abrir la stream.
    feeBps: 0,
    treasuryPkh: treasuryPkh(),
    createFeeBps: config.createFeeBps,
  };
}

/** Deriva la policy que emite el NFT de recibo. */
export function streamNftPolicy(params: StreamNftParams): StreamNft {
  const compiled = findValidator("stream_nft.mint");
  const code = applyParamsToScript(
    compiled,
    [builtinByteString(params.treasuryPkh), integer(params.feeBps)],
    "JSON",
  );
  return { code, policyId: resolveScriptHash(code, "V3") };
}

export function findValidator(suffix: string): string {
  const data = blueprint as Blueprint | null;
  if (data === null) {
    throw new Error(
      "No hay blueprint embebido. Construí on-chain (just build-on-chain) y volvé a levantar el frontend.",
    );
  }
  const validator = data.validators.find(
    (item) => item.title === suffix || item.title.endsWith(`.${suffix}`),
  );
  if (!validator) {
    throw new Error(`El validador "${suffix}" no está en el blueprint.`);
  }
  return validator.compiledCode;
}

/** Deriva el script del stream y su dirección para los parámetros dados. */
export function streamScript(params: StreamParams = paramsFromEnv()): StreamScript {
  const compiled = findValidator("stream.spend");
  const nft = streamNftPolicy({
    treasuryPkh: params.treasuryPkh,
    feeBps: params.createFeeBps,
  });
  const code = applyParamsToScript(
    compiled,
    [
      builtinByteString(params.settingsPolicyId),
      // El token name del env es legible ("settings"); en Plutus va en hex.
      builtinByteString(stringToHex(params.settingsTokenName)),
      builtinByteString(nft.policyId),
      integer(params.feeBps),
      builtinByteString(params.treasuryPkh),
    ],
    "JSON",
  );
  const hash = resolveScriptHash(code, "V3");
  const address = new TxBuilder({ network: NETWORK }).scriptAddress({
    code,
    version: "V3",
  });
  return { code, hash, address, nftPolicyId: nft.policyId, nftCode: nft.code };
}
