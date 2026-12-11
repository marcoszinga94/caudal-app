// @vitest-environment node
import { describe, expect, it } from "vitest";

import { SCRIPT_ADDRESS, SCRIPT_HASH, SETTINGS_POLICY_ID, TREASURY_PKH } from "../../test/fixtures";
import { findValidator, paramsFromEnv, streamNftPolicy, streamScript } from "./scripts";

const params = {
  settingsPolicyId: SETTINGS_POLICY_ID,
  settingsTokenName: "settings",
  feeBps: 0,
  treasuryPkh: TREASURY_PKH,
  createFeeBps: 75,
};

describe("scripts", () => {
  it("deriva el script y la dirección del stream desplegados", () => {
    const script = streamScript(params);
    expect(script.hash).toBe(SCRIPT_HASH);
    expect(script.address).toBe(SCRIPT_ADDRESS);
  });

  it("el env de preprod produce los mismos parámetros", () => {
    const script = streamScript(paramsFromEnv());
    expect(script.hash).toBe(SCRIPT_HASH);
    expect(script.address).toBe(SCRIPT_ADDRESS);
  });

  it("cambiar un parámetro cambia el hash", () => {
    const other = streamScript({ ...params, feeBps: 50 });
    expect(other.hash).not.toBe(SCRIPT_HASH);
    expect(other.address).not.toBe(SCRIPT_ADDRESS);
  });

  it("encuentra los validadores en el blueprint", () => {
    expect(typedHex(findValidator("stream.spend"))).toBe(true);
    expect(typedHex(findValidator("stream_nft.mint"))).toBe(true);
  });

  it("deriva la policy del NFT de recibo", () => {
    const policy = streamNftPolicy({
      treasuryPkh: TREASURY_PKH,
      feeBps: 75,
      settingsPolicyId: SETTINGS_POLICY_ID,
      settingsTokenName: "settings",
    });
    expect(policy.policyId).toBe("3e9417c5a218e2fde20a358093a7d603fda88f70708d5a337403bce2");
    expect(typedHex(policy.code)).toBe(true);
  });
});

const typedHex = (value: string): boolean => /^[0-9a-f]+$/i.test(value) && value.length > 100;
