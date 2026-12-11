// @vitest-environment node
import { serializeData } from "@meshsdk/core";
import { settingsDatumToData } from "@contracts-library/meshjs";
import { describe, expect, it } from "vitest";

import type { SettingsDeployment } from "./config";
import { decodeSettings, protocolSettingsData, settingsParams, settingsRefFor } from "./settings";

const deployment: SettingsDeployment = {
  seedUtxo: { txHash: "11".repeat(32), outputIndex: 0 },
  authKeyHash: "d0466cb64dacf43299812aac1ca06c01790d9c6799f3675791138ea8",
  applyDelay: 0,
};

const datumCbor = (paused: boolean, next: boolean | null = null, nextApply: number | null = null) =>
  serializeData(
    settingsDatumToData({
      current: protocolSettingsData(paused),
      next: next === null ? null : protocolSettingsData(next),
      nextApply,
    }),
  );

describe("Settings", () => {
  it("decodifica el flag actual sin propuesta", () => {
    expect(decodeSettings(datumCbor(true)).state).toEqual({ paused: true, pending: null });
    expect(decodeSettings(datumCbor(false)).state).toEqual({ paused: false, pending: null });
  });

  it("decodifica una propuesta pendiente", () => {
    expect(decodeSettings(datumCbor(false, true, 1_234)).state).toEqual({
      paused: false,
      pending: { paused: true, applyAfter: 1_234 },
    });
  });

  it("usa el token name en hex y una policy de 56 caracteres", () => {
    expect(settingsParams(deployment).settingsTokenName).toBe("73657474696e6773");
    const ref = settingsRefFor(deployment);
    expect(ref.policyId).toHaveLength(56);
    expect(ref.tokenName).toBe("73657474696e6773");
    expect(ref.address.startsWith("addr_test1")).toBe(true);
  });
});
