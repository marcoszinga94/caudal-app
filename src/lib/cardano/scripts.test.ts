// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  SCRIPT_ADDRESS,
  SCRIPT_HASH,
  SETTINGS_POLICY_ID,
  TREASURY_PKH,
} from "../../test/fixtures";
import { findValidator, paramsFromEnv, streamScript } from "./scripts";

const params = {
  settingsPolicyId: SETTINGS_POLICY_ID,
  settingsTokenName: "settings",
  feeBps: 30,
  treasuryPkh: TREASURY_PKH,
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

  it("encuentra el validador en el blueprint", () => {
    const code = findValidator("stream.spend");
    expect(typedHex(code)).toBe(true);
  });
});

const typedHex = (value: string): boolean => /^[0-9a-f]+$/i.test(value) && value.length > 100;
