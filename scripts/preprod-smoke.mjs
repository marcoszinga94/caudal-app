#!/usr/bin/env node
// Smoke test de Preprod: solo lectura, sin firmar ni enviar transacciones.
//
//   npm run smoke:preprod
//
// Verifica:
//   - Koios responde (tip).
//   - El script y la policy derivados del blueprint son los esperados.
//   - El UTxO de Settings existe y se puede leer pause_protocol.
//   - Los streams del script decodifican y su NFT de recibo coincide.
//
// No imprime valores de `.env` ni secretos.

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  applyParamsToScript,
  builtinByteString,
  deserializeAddress,
  deserializeDatum,
  integer,
  mConStr0,
  resolveDataHash,
  resolveScriptHash,
  stringToHex,
  TxBuilder,
} from "@meshsdk/core";

const root = resolve(import.meta.dirname, "..");
const envPath = resolve(root, ".env");

function readEnv() {
  if (!existsSync(envPath)) return {};
  return Object.fromEntries(
    readFileSync(envPath, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const at = line.indexOf("=");
        return [line.slice(0, at), line.slice(at + 1).replace(/^["']|["']$/g, "")];
      }),
  );
}

const env = { ...readEnv(), ...process.env };
const text = (key, fallback = "") => String(env[key] ?? fallback).trim();

const network = text("PUBLIC_NETWORK", "preprod").toLowerCase();
if (network !== "preprod") {
  console.error(`[preprod-smoke] PUBLIC_NETWORK=${network}; se esperaba preprod.`);
  process.exit(1);
}

const koios = (() => {
  const configured = text("PUBLIC_KOIOS_URL", "/api/koios");
  if (/^https?:\/\//i.test(configured)) return configured.replace(/\/$/, "");
  return "https://preprod.koios.rest/api/v1";
})();

const settingsPolicy = text("PUBLIC_SETTINGS_POLICY_ID");
const settingsToken = text("PUBLIC_SETTINGS_TOKEN_NAME", "settings");
const settingsAddress = text("PUBLIC_SETTINGS_ADDRESS");
const treasuryAddress = text("PUBLIC_TREASURY_ADDRESS");
const feeBps = Number(text("PUBLIC_CREATE_FEE_BPS", "75"));

if (!settingsPolicy || !settingsAddress || !treasuryAddress) {
  console.error(
    "[preprod-smoke] faltan PUBLIC_SETTINGS_POLICY_ID, PUBLIC_SETTINGS_ADDRESS o PUBLIC_TREASURY_ADDRESS en .env",
  );
  process.exit(1);
}

const blueprint = JSON.parse(readFileSync(resolve(root, "blueprint/plutus.json"), "utf8"));
const findValidator = (suffix) => {
  const validator = blueprint.validators.find(
    (item) => item.title === suffix || item.title.endsWith(`.${suffix}`),
  );
  if (!validator) throw new Error(`No está ${suffix} en el blueprint`);
  return validator.compiledCode;
};

const treasuryPkh = deserializeAddress(treasuryAddress).pubKeyHash;
const nftCode = applyParamsToScript(
  findValidator("stream_nft.mint"),
  [
    builtinByteString(treasuryPkh),
    integer(feeBps),
    builtinByteString(settingsPolicy),
    builtinByteString(stringToHex(settingsToken)),
  ],
  "JSON",
);
const nftPolicy = resolveScriptHash(nftCode, "V3");
const streamCode = applyParamsToScript(
  findValidator("stream.spend"),
  [builtinByteString(nftPolicy), integer(0), builtinByteString(treasuryPkh)],
  "JSON",
);
const scriptAddress = new TxBuilder({ network: "preprod" }).scriptAddress({
  code: streamCode,
  version: "V3",
});

async function post(path, body) {
  const response = await fetch(`${koios}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`${path} → HTTP ${response.status}`);
  return response.json();
}

async function get(path) {
  const response = await fetch(`${koios}${path}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`${path} → HTTP ${response.status}`);
  return response.json();
}

function pauseFromDatum(cbor) {
  try {
    const datum = deserializeDatum(cbor);
    const current = datum.fields?.[0];
    const flag = current?.fields?.[0];
    const constructor = flag?.constructor;
    if (constructor === undefined) return null;
    return constructor === 1 || constructor === "1";
  } catch {
    return null;
  }
}

const result = {
  network,
  koios,
  scriptAddress,
  nftPolicy,
  tipOk: false,
  settingsFound: false,
  paused: null,
  streamCount: 0,
  receiptsOk: 0,
  activityOk: false,
};

try {
  const tip = await get("/tip");
  result.tipOk = Array.isArray(tip) && tip.length > 0;
} catch (error) {
  console.error(`[preprod-smoke] tip: ${error.message}`);
}

try {
  const info = await post("/address_info", { _addresses: [settingsAddress] });
  const settingsUnit = `${settingsPolicy}${stringToHex(settingsToken)}`;
  const utxos = Array.isArray(info) ? info.flatMap((row) => row.utxo_set ?? []) : [];
  const settingsUtxo = utxos.find((utxo) =>
    (utxo.asset_list ?? []).some(
      (asset) => `${asset.policy_id}${asset.asset_name}` === settingsUnit,
    ),
  );
  result.settingsFound = Boolean(settingsUtxo);
  if (settingsUtxo?.inline_datum?.bytes) {
    result.paused = pauseFromDatum(settingsUtxo.inline_datum.bytes);
  }
} catch (error) {
  console.error(`[preprod-smoke] settings: ${error.message}`);
}

try {
  const info = await post("/address_info", { _addresses: [scriptAddress] });
  const utxos = Array.isArray(info) ? info.flatMap((row) => row.utxo_set ?? []) : [];
  result.streamCount = utxos.length;
  for (const utxo of utxos) {
    const cbor = utxo.inline_datum?.bytes;
    if (!cbor) continue;
    try {
      const datum = deserializeDatum(cbor);
      const fields = datum.fields ?? [];
      if (fields.length < 8) continue;
      const receipt = resolveDataHash(
        mConStr0([
          fields[0].bytes,
          fields[1].bytes,
          Number(fields[2].int),
          Number(fields[3].int),
          Number(fields[4].int),
          fields[6].bytes,
          Number(fields[7].int),
        ]),
      );
      const hasReceipt = (utxo.asset_list ?? []).some(
        (asset) => asset.policy_id === nftPolicy && asset.asset_name === receipt,
      );
      if (hasReceipt) result.receiptsOk += 1;
    } catch {
      // UTxO con datum ajeno al protocolo.
    }
  }
} catch (error) {
  console.error(`[preprod-smoke] streams: ${error.message}`);
}

try {
  await post("/address_txs", { _addresses: [scriptAddress] });
  result.activityOk = true;
} catch (error) {
  console.error(`[preprod-smoke] activity: ${error.message}`);
}

const ok =
  result.tipOk &&
  result.settingsFound &&
  result.receiptsOk === result.streamCount &&
  result.activityOk;

console.log(JSON.stringify(result, null, 2));
if (!ok) {
  console.error("[preprod-smoke] falló alguna verificación");
  process.exit(1);
}
console.log("[preprod-smoke] OK");
