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
};

export type StreamScript = {
  /** CBOR del validador con los parámetros aplicados. */
  code: string;
  /** Script hash (payment credential de la dirección). */
  hash: string;
  /** Dirección del script en preprod. */
  address: string;
};

/** Los parámetros con los que se despliega el validador en preprod. */
export function paramsFromEnv(): StreamParams {
  return {
    settingsPolicyId: config.settingsPolicyId,
    settingsTokenName: config.settingsTokenName,
    // El fee por cobro quedó en 0: la comisión se cobra al abrir la stream.
    feeBps: 0,
    treasuryPkh: treasuryPkh(),
  };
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
  const code = applyParamsToScript(
    compiled,
    [
      builtinByteString(params.settingsPolicyId),
      // El token name del env es legible ("settings"); en Plutus va en hex.
      builtinByteString(stringToHex(params.settingsTokenName)),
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
  return { code, hash, address };
}
