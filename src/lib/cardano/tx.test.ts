// @vitest-environment node
import { DEFAULT_V3_COST_MODEL_LIST, deserializeDatum, TxBuilder } from "@meshsdk/core";
import { deserializeTx } from "@meshsdk/core-cst";
import { describe, expect, it } from "vitest";

import {
  COMPANY_PKH,
  FIXED_NOW,
  NFT_POLICY_ID,
  PROTOCOL,
  SCRIPT_ADDRESS,
  SEED_INDEX,
  SEED_TX,
  SETTINGS_UTXO,
  TREASURY_ADDRESS,
  WORKER_ADDRESS,
  WORKER_PKH,
  makeStream,
  payerUtxos,
} from "../../test/fixtures";
import { accruedAt } from "./chain";
import { streamScript } from "./scripts";
import {
  CANCEL_VALIDITY_WINDOW_MS,
  cancelStreamParts,
  claimFinalStreamParts,
  claimStreamParts,
  createStreamParts,
  streamReceipt,
} from "./tx";

const SCRIPT = streamScript({
  settingsPolicyId: "b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce",
  settingsTokenName: "settings",
  feeBps: 0,
  createFeeBps: 75,
  treasuryPkh: "d0466cb64dacf43299812aac1ca06c01790d9c6799f3675791138ea8",
});

const addressOf = (out: any): string => {
  const address = out.address();
  if (typeof address.toBech32 === "function") return address.toBech32();
  if (typeof address.to_bech32 === "function") return address.to_bech32();
  return String(address);
};

const lovelaceOfPart = (part: any): bigint => {
  const amount = part.output?.amount;
  if (amount?.coin !== undefined) return BigInt(amount.coin);
  if (amount?.lovelace !== undefined) return BigInt(amount.lovelace);
  const ada = amount?.find?.((asset: any) => asset.unit === "lovelace");
  return BigInt(ada?.quantity ?? 0);
};

describe("createStreamParts", () => {
  const seed = { txHash: SEED_TX, outputIndex: SEED_INDEX };
  const byLabel = (parts: ReturnType<typeof createStreamParts>, label: string) =>
    parts.find((part: any) => part.label === label) as any;

  it("gasta el seed y paga el monto al script con datum inline", () => {
    const parts = createStreamParts(
      {
        senderPkh: COMPANY_PKH,
        recipientPkh: WORKER_PKH,
        totalLovelace: 100_000_000,
        days: 30,
        seed,
      },
      SCRIPT,
      FIXED_NOW,
      75,
    );
    expect(parts).toHaveLength(4);
    const seedPart = byLabel(parts, "seed");
    expect(seedPart.kind).toBe("spend");
    expect(seedPart.input.transaction_id).toBe(SEED_TX);
    expect(seedPart.input.index).toBe(SEED_INDEX);

    const part = byLabel(parts, "stream");
    expect(part.kind).toBe("output");
    expect(part.output.address).toBe(SCRIPT_ADDRESS);
    expect(lovelaceOfPart(part)).toBe(100_000_000n);
    const receipt = streamReceipt({
      sender: COMPANY_PKH,
      recipient: WORKER_PKH,
      total: 100_000_000,
      start: FIXED_NOW,
      end: FIXED_NOW + 30 * 86_400_000,
      seedTx: SEED_TX,
      seedIndex: SEED_INDEX,
    });
    expect((part.output.amount as any).multiasset[NFT_POLICY_ID][receipt]).toBe("1");
    const nft = byLabel(parts, "stream-nft");
    expect(nft.kind).toBe("mint");
    expect(nft.assets[receipt]).toBe("1");
    const sender = byLabel(parts, "sender");
    expect(sender.kind).toBe("guard");
    expect(sender.credential.value).toBe(COMPANY_PKH);
    expect(part.output.plutus_data?.type).toBe("DATA");
    const datum = deserializeDatum(part.output.plutus_data.value.hex);
    expect(datum.fields[0].bytes).toBe(COMPANY_PKH);
    expect(datum.fields[1].bytes).toBe(WORKER_PKH);
    expect(Number(datum.fields[2].int)).toBe(100_000_000);
    expect(Number(datum.fields[5].int)).toBe(0);
    expect(datum.fields[6].bytes).toBe(SEED_TX);
    expect(Number(datum.fields[7].int)).toBe(SEED_INDEX);
  });

  it("referencia Settings para que la policy pueda frenar aperturas", () => {
    const parts = createStreamParts(
      {
        senderPkh: COMPANY_PKH,
        recipientPkh: WORKER_PKH,
        totalLovelace: 100_000_000,
        days: 30,
        seed,
      },
      SCRIPT,
      FIXED_NOW,
      75,
      SETTINGS_UTXO,
    );
    expect(byLabel(parts, "settings").kind).toBe("referenceInput");
  });

  it("rechaza montos o duraciones fuera de rango", () => {
    expect(() =>
      createStreamParts(
        {
          senderPkh: COMPANY_PKH,
          recipientPkh: WORKER_PKH,
          totalLovelace: 1,
          days: 30,
          seed,
        },
        SCRIPT,
        FIXED_NOW,
        75,
      ),
    ).toThrow("streamAmountRange");

    expect(() =>
      createStreamParts(
        {
          senderPkh: COMPANY_PKH,
          recipientPkh: WORKER_PKH,
          totalLovelace: 100_000_000,
          days: 0,
          seed,
        },
        SCRIPT,
        FIXED_NOW,
        75,
      ),
    ).toThrow("streamDurationRange");
  });

  it("cobra la comisión de creación cuando supera el min-UTxO", () => {
    const parts = createStreamParts(
      {
        senderPkh: COMPANY_PKH,
        recipientPkh: WORKER_PKH,
        totalLovelace: 600_000_000,
        days: 30,
        seed,
      },
      SCRIPT,
      FIXED_NOW,
      75,
    );
    expect(parts).toHaveLength(5);
    const fee = byLabel(parts, "create-fee");
    expect(fee.output.address).toBe(TREASURY_ADDRESS);
    expect(lovelaceOfPart(fee)).toBe(4_500_000n);
  });
});

it("deriva el mismo recibo que el contrato", () => {
  expect(
    streamReceipt({
      sender: "33333333333333333333333333333333333333333333333333333333",
      recipient: "44444444444444444444444444444444444444444444444444444444",
      total: 1_000,
      start: 1_000,
      end: 2_000,
      seedTx: "8888888888888888888888888888888888888888888888888888888888888888",
      seedIndex: 1,
    }),
  ).toBe("79da5f19e483092695960facc6926fc4996d815a9ddd69469cb8ebecb69a70bd");
});

describe("claimStreamParts", () => {
  const parts = claimStreamParts(makeStream(), SCRIPT, WORKER_ADDRESS, FIXED_NOW);
  const byLabel = (label: string) => parts.find((part: any) => part.label === label) as any;
  const byKind = (kind: string) => parts.find((part) => part.kind === kind) as any;

  it("declara al trabajador como required signer", () => {
    const guard = byLabel("recipient");
    expect(guard.kind).toBe("guard");
    expect(guard.credential.value).toBe(WORKER_PKH);
  });

  it("gasta el stream y no depende de Settings", () => {
    const spend = byLabel("stream");
    expect(spend.kind).toBe("spend");
    expect(spend.input.transaction_id).toBe(makeStream().utxo.input.txHash);
    expect(byLabel("settings")).toBeUndefined();
  });

  it("fija la validez y la ventana de 15 minutos", () => {
    const validity = byKind("validity");
    expect(validity.from).toBe(FIXED_NOW);
    expect(validity.until).toBe(FIXED_NOW + 15 * 60_000);
  });

  it("paga al trabajador el total devengado y deja la continuación", () => {
    const pay = byLabel("pay");
    expect(pay.output.address).toBe(WORKER_ADDRESS);
    expect(lovelaceOfPart(pay)).toBe(50_000_000n);

    const next = byLabel("next");
    expect(next.output.address).toBe(SCRIPT_ADDRESS);
    expect(lovelaceOfPart(next)).toBe(50_000_000n);
    const datum = deserializeDatum(next.output.plutus_data.value.hex);
    expect(datum.fields[1].bytes).toBe(WORKER_PKH);
    expect(Number(datum.fields[5].int)).toBe(50_000_000);

    expect(byLabel("fee")).toBeUndefined();
  });

  it("rechaza cobrar cuando el pago no supera el mínimo", () => {
    const tiny = makeStream({
      total: 100_000_000,
      start: FIXED_NOW - 3_600_000,
      end: FIXED_NOW + 99 * 3_600_000,
    });
    expect(() => claimStreamParts(tiny, SCRIPT, WORKER_ADDRESS, FIXED_NOW)).toThrow(
      "payoutNotEnough",
    );
  });

  it("rechaza cobrar si la continuación queda por debajo del mínimo", () => {
    const almostDone = makeStream({
      total: 100_000_000,
      start: FIXED_NOW - 86_400_000,
      end: FIXED_NOW - 1000,
    });
    expect(() => claimStreamParts(almostDone, SCRIPT, WORKER_ADDRESS, FIXED_NOW)).toThrow(
      "payoutBelowMin",
    );
  });
});

describe("claimFinalStreamParts", () => {
  const finished = makeStream({
    start: FIXED_NOW - 2 * 86_400_000,
    end: FIXED_NOW - 86_400_000,
  });
  const parts = claimFinalStreamParts(finished, SCRIPT, WORKER_ADDRESS, FIXED_NOW);
  const byLabel = (label: string) => parts.find((part: any) => part.label === label) as any;

  it("paga todo, quema el NFT y no deja continuación", () => {
    expect(byLabel("next")).toBeUndefined();
    expect(byLabel("stream-nft-burn").kind).toBe("mint");
    expect(byLabel("pay").output.address).toBe(WORKER_ADDRESS);
    expect(lovelaceOfPart(byLabel("pay"))).toBe(100_000_000n);
  });

  it("rechaza cerrar antes de que termine", () => {
    expect(() => claimFinalStreamParts(makeStream(), SCRIPT, WORKER_ADDRESS, FIXED_NOW)).toThrow(
      "streamNotFinished",
    );
  });

  it("cubre el mínimo de salida con la wallet si queda muy poco", () => {
    const dust = makeStream({
      total: 2_000_000,
      start: FIXED_NOW - 2 * 86_400_000,
      end: FIXED_NOW - 86_400_000,
      withdrawn: 1_500_000,
    });
    const dustParts = claimFinalStreamParts(dust, SCRIPT, WORKER_ADDRESS, FIXED_NOW);
    const pay = dustParts.find((part: any) => part.label === "pay") as any;
    expect(lovelaceOfPart(pay)).toBe(1_500_000n);
  });
});

describe("cancelStreamParts", () => {
  const stream = makeStream();
  const parts = cancelStreamParts(stream, SCRIPT, WORKER_ADDRESS, FIXED_NOW);
  const byLabel = (label: string) => parts.find((part: any) => part.label === label) as any;
  const byKind = (kind: string) => parts.find((part: any) => part.kind === kind) as any;

  it("declara a la empresa como required signer", () => {
    expect(byLabel("sender").credential.value).toBe(COMPANY_PKH);
  });

  it("liquida al upper bound de la ventana de cancelación", () => {
    // El validador usa el upper bound: no se puede forjar un lower en el pasado
    // para pagar menos de lo devengado.
    const validity = byKind("validity");
    expect(validity.from).toBe(FIXED_NOW);
    expect(validity.until).toBe(FIXED_NOW + CANCEL_VALIDITY_WINDOW_MS);
  });

  it("cierra el stream sin continuación y paga al trabajador lo devengado al upper", () => {
    expect(parts.some((part) => (part as any).output?.address === SCRIPT_ADDRESS)).toBe(false);
    const pay = byLabel("pay");
    expect(pay.output.address).toBe(WORKER_ADDRESS);
    const expected =
      accruedAt(stream.total, stream.start, stream.end, FIXED_NOW + CANCEL_VALIDITY_WINDOW_MS) -
      stream.withdrawn;
    expect(lovelaceOfPart(pay)).toBe(BigInt(expected));
    expect(byLabel("fee")).toBeUndefined();
  });
});

describe("tx build (sin red)", () => {
  const provider = {
    fetchProtocolParameters: async () => PROTOCOL,
    fetchLatestBlock: async () => ({
      hash: "0".repeat(64),
      block_no: 1,
      slot: 141_253_000,
      time: Math.floor(FIXED_NOW / 1000),
    }),
    fetchAddressUTxOs: async () => [],
    fetchUTxOs: async () => [],
    fetchCostModels: async () => ({}),
    submitTx: async () => "0".repeat(64),
  } as never;
  const payer = { changeAddress: WORKER_ADDRESS, utxos: payerUtxos() };

  it("construye el cobro con los outputs y el datum esperados", async () => {
    const parts = claimStreamParts(makeStream(), SCRIPT, WORKER_ADDRESS, FIXED_NOW);
    const built = await new TxBuilder({
      network: "preprod",
      provider,
      evaluator: null,
      costModels: [[], [], DEFAULT_V3_COST_MODEL_LIST],
    }).build(parts, { payer });
    const body: any = deserializeTx(built.partialTx).body();
    const outputs: any[] = body.outputs() as any;
    expect(outputs.length).toBeGreaterThanOrEqual(3);

    const scriptOut = outputs.find((out) => addressOf(out) === SCRIPT_ADDRESS);
    expect(scriptOut).toBeDefined();
    expect(scriptOut.datum().kind()).toBe(1);
  }, 30_000);

  it("construye la cancelación sin output al script", async () => {
    const parts = cancelStreamParts(makeStream(), SCRIPT, WORKER_ADDRESS, FIXED_NOW);
    const built = await new TxBuilder({
      network: "preprod",
      provider,
      evaluator: null,
      costModels: [[], [], DEFAULT_V3_COST_MODEL_LIST],
    }).build(parts, { payer });
    const body: any = deserializeTx(built.partialTx).body();
    const outputs: any[] = body.outputs() as any;
    expect(outputs.some((out) => addressOf(out) === SCRIPT_ADDRESS)).toBe(false);
  }, 30_000);
});
