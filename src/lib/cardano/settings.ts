import {
  type BuiltTx,
  type Data,
  deserializeDatum,
  mConStr0,
  mConStr1,
  resolveScriptHash,
  stringToHex,
  TxBuilder,
  type TxWallet,
  type UTxO,
} from "@meshsdk/core";
import {
  applyParts,
  proposalTiming,
  proposeParts,
  type SettingsDatum,
  type SettingsParams,
  settingsScriptAddress,
  settingsTypedScript,
} from "@contracts-library/meshjs";

import { config, type SettingsDeployment } from "./config";
import { getProvider, type ChainProvider } from "./chain";

/**
 * Ventana de validez de la propuesta; el apply espera a que termine.
 * 60 s es suficiente para que la tx entre en Preprod sin sumar 3 min de espera.
 */
export const PROPOSE_TTL_MS = 60_000;

export type SettingsState = {
  paused: boolean;
  pending: { paused: boolean; applyAfter: number } | null;
};

export type SettingsRef = {
  policyId: string;
  tokenName: string;
  address: string;
};

/** El nombre del token de Settings es hex en la cadena. */
const tokenNameHex = (): string => stringToHex(config.settingsTokenName);

/** Parámetros del validador de Settings de contracts-library. */
export function settingsParams(deployment: SettingsDeployment): SettingsParams {
  const auth = { kind: "key", hash: deployment.authKeyHash } as const;
  return {
    seedUtxo: deployment.seedUtxo,
    proposeAuth: auth,
    applyAuth: auth,
    applyDelay: deployment.applyDelay,
    settingsTokenName: tokenNameHex(),
  };
}

export function settingsScriptFor(deployment: SettingsDeployment) {
  return settingsTypedScript(settingsParams(deployment));
}

export function settingsRefFor(deployment: SettingsDeployment): SettingsRef {
  const script = settingsScriptFor(deployment);
  return {
    policyId: resolveScriptHash(script.code, script.version),
    tokenName: tokenNameHex(),
    address: settingsScriptAddress(script, config.networkId),
  };
}

/** `ProtocolSettings { pause_protocol }`: `Constr 0 [Bool]`. */
export function protocolSettingsData(paused: boolean): Data {
  return mConStr0([paused ? mConStr1([]) : mConStr0([])]);
}

type PlutusJson = {
  constructor?: number | bigint;
  fields?: PlutusJson[];
  int?: number | bigint;
};

function constrIndex(value: PlutusJson | undefined): number | null {
  const index = value?.constructor;
  return typeof index === "number" || typeof index === "bigint" ? Number(index) : null;
}

function decodePaused(value: PlutusJson | undefined): boolean {
  const flag = constrIndex(value?.fields?.[0]);
  if (constrIndex(value) !== 0 || (flag !== 0 && flag !== 1)) {
    throw new Error("Settings value is not a ProtocolSettings record");
  }
  return flag === 1;
}

function decodeOption(value: PlutusJson | undefined): PlutusJson | null {
  return constrIndex(value) === 0 ? (value?.fields?.[0] ?? null) : null;
}

/** Decodifica el datum inline del UTxO de Settings. */
export function decodeSettings(datumCbor: string): {
  state: SettingsState;
  datum: SettingsDatum;
} {
  const json = deserializeDatum<PlutusJson>(datumCbor);
  const [current, next, nextApply] = json.fields ?? [];
  const paused = decodePaused(current);
  const nextValue = decodeOption(next);
  const nextApplyValue = decodeOption(nextApply);
  const pending =
    nextValue && nextApplyValue?.int !== undefined
      ? { paused: decodePaused(nextValue), applyAfter: Number(nextApplyValue.int) }
      : null;
  return {
    state: { paused, pending },
    datum: {
      current: protocolSettingsData(paused),
      next: pending ? protocolSettingsData(pending.paused) : null,
      nextApply: pending ? pending.applyAfter : null,
    },
  };
}

/** El "ahora" de la cadena: tiempo del último bloque. */
export async function chainTime(provider: ChainProvider): Promise<number> {
  const block = await provider.fetchLatestBlock?.();
  if (!block) throw new Error("El provider no expone el último bloque");
  return Number(block.time) * 1000;
}

async function findSettingsUtxo(
  provider: ChainProvider,
  ref: SettingsRef,
): Promise<UTxO | undefined> {
  const utxos = await provider.fetchAddressUTxOs(ref.address, ref.policyId + ref.tokenName);
  return utxos.find((utxo) => utxo.output.plutusData !== undefined);
}

/** Cliente de Settings: leer, proponer y aplicar el flag de pausa. */
export class ProtocolSettings {
  readonly ref: SettingsRef;
  private readonly deployment: SettingsDeployment;
  private readonly provider: ChainProvider;
  private readonly builder: TxBuilder;

  constructor(
    private readonly wallet: TxWallet,
    deployment: SettingsDeployment,
    provider: ChainProvider = getProvider(),
  ) {
    this.deployment = deployment;
    this.provider = provider;
    this.ref = settingsRefFor(deployment);
    this.builder = new TxBuilder({ network: config.network, provider });
  }

  async fetch(): Promise<{ utxo: UTxO; state: SettingsState; datum: SettingsDatum }> {
    const utxo = await findSettingsUtxo(this.provider, this.ref);
    if (!utxo?.output.plutusData) {
      throw new Error(`Settings UTxO not found at ${this.ref.address}`);
    }
    return { utxo, ...decodeSettings(utxo.output.plutusData) };
  }

  async read(): Promise<SettingsState> {
    return (await this.fetch()).state;
  }

  /** "Ahora" según la cadena (hora del último bloque), en POSIX ms. */
  async chainNow(): Promise<number> {
    return chainTime(this.provider);
  }

  async proposePaused(
    paused: boolean,
    now?: number,
  ): Promise<{ built: BuiltTx; applyAfter: number }> {
    const validFrom = now ?? (await chainTime(this.provider));
    const { utxo, datum } = await this.fetch();
    const timing = {
      validFrom,
      applyDelay: this.deployment.applyDelay,
      ttlMs: PROPOSE_TTL_MS,
    };
    const parts = proposeParts({
      ...timing,
      script: settingsScriptFor(this.deployment),
      settingsUtxo: utxo,
      datum,
      newValue: protocolSettingsData(paused),
      proposeAuth: { kind: "key", hash: this.deployment.authKeyHash },
    });
    const built = await this.builder.build(parts, { payer: this.wallet });
    return { built, applyAfter: proposalTiming(timing).nextApply };
  }

  async apply(now?: number): Promise<BuiltTx> {
    const validFrom = now ?? (await chainTime(this.provider));
    const { utxo, datum } = await this.fetch();
    const parts = applyParts({
      script: settingsScriptFor(this.deployment),
      settingsUtxo: utxo,
      datum,
      validFrom,
      applyAuth: { kind: "key", hash: this.deployment.authKeyHash },
    });
    return this.builder.build(parts, { payer: this.wallet });
  }
}
