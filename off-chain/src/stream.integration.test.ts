import { existsSync } from "node:fs";

import { config as loadDotenv } from "dotenv";
import {
  deserializeAddress,
  guard,
  mConStr1,
  MeshWallet,
  mint,
  spend,
  TxBuilder,
  validity,
  YaciProvider,
  type BuiltTx,
} from "@meshsdk/core";
import { describe, expect, it } from "vitest";

import { resolveNetwork, waitForTx, waitUntil } from "./node.js";
import { chainTime, launchSettings, ProtocolSettings } from "./settings.js";
import { hasBundledBlueprint, streamReceipt, StreamContract } from "./stream.js";

// End-to-end integration test against a real local devnet (Yaci DevKit):
// launch Settings, create a stream, claim part of it, cancel it, create and
// claim-final a second stream, then pause/unpause the protocol. It is gated so
// it runs ONLY when a devnet is available and the on-chain blueprint has been
// built:
//
//   • INDEXER_URL — written to ../.env by `just -f devnet/Justfile dev`, or
//     exported by the devnet component's ephemeral `just test`.
//   • a bundled blueprint — produced by the on-chain `just build`.
//
// Otherwise it skips, so `just test` stays green with no devnet. This file ends
// in `.test.ts`, so it is excluded from the library build (tsconfig) and never
// reaches the importable package.

for (const path of ["../.env", ".env.local", ".env"]) {
  if (existsSync(path)) loadDotenv({ path, override: false });
}

const indexerUrl = (process.env.INDEXER_URL ?? "").trim();
const adminUrl = (process.env.YACI_ADMIN_URL ?? "http://localhost:10000").trim();
const canRun = indexerUrl !== "" && hasBundledBlueprint();

// When set (by the end-to-end CI smoke test), a skip is a failure — but only
// once a devnet is actually live (INDEXER_URL set).
const requireDevnet = (process.env.CARDANO_INIT_REQUIRE_DEVNET ?? "").trim() !== "";

if (requireDevnet && indexerUrl !== "" && !hasBundledBlueprint()) {
  describe("Caudal stream on a Yaci devnet", () => {
    it("must run under CARDANO_INIT_REQUIRE_DEVNET (devnet is live)", () => {
      throw new Error(
        "Devnet is live but no bundled blueprint — build the on-chain component first.",
      );
    });
  });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// The ledger evaluates the final transaction (the scripts depend on the
// validity range); fixed ExUnits are enough for this contract.
const EX_UNITS = { mem: 500_000, steps: 200_000_000 };

/** Sign a built transaction with its payer and submit it. Returns the tx hash. */
async function signAndSubmit(built: BuiltTx): Promise<string> {
  await built.sign();
  await built.submit();
  return built.txHash;
}

/** Poll `fn` until `ok(result)` or we run out of tries. */
async function poll<T>(
  fn: () => Promise<T>,
  ok: (value: T) => boolean,
  tries = 60,
  ms = 1_000,
): Promise<T> {
  let last!: T;
  for (let index = 0; index < tries; index++) {
    last = await fn();
    if (ok(last)) return last;
    await wait(ms);
  }
  throw new Error("timed out waiting for the devnet to reach the expected state");
}

/** A fresh throwaway wallet funded from the Yaci faucet. */
async function brewWallet(provider: YaciProvider): Promise<{
  wallet: MeshWallet;
  address: string;
  words: string[];
}> {
  const brewed = MeshWallet.brew();
  const words = Array.isArray(brewed) ? brewed : String(brewed).split(/\s+/);
  const wallet = new MeshWallet({
    networkId: 0,
    fetcher: provider,
    submitter: provider,
    key: { type: "mnemonic", words },
  });
  await wallet.init();
  const address = await wallet.getChangeAddress();

  // Yaci's topup amount is in ADA, not lovelace. Fund collateral plus two
  // spendable UTxOs so the wallet can pay fees and split collateral if needed.
  await provider.addressTopup(address, "10");
  await provider.addressTopup(address, "10000");
  await provider.addressTopup(address, "10000");
  await poll(
    () => provider.fetchAddressUTxOs(address),
    (utxos) => utxos.length >= 3,
  );

  return { wallet, address, words };
}

(canRun ? describe : describe.skip)("Caudal stream on a Yaci devnet", () => {
  it("creates, claims, cancels, claims final and respects the pause", async () => {
    const provider = new YaciProvider(indexerUrl, adminUrl);
    const sender = await brewWallet(provider);
    const recipient = await brewWallet(provider);

    const network = await resolveNetwork(
      {
        network: "preprod",
        networkId: 0,
        provider: { kind: "yaci", url: indexerUrl, adminUrl },
        mnemonic: sender.words,
        treasuryAddress: sender.address,
        createFeeBps: 75,
      },
      provider,
    );
    const settingsInput = { provider, wallet: sender.wallet, network };

    // Launch an unpaused Settings instance owned by the sender's key.
    const launch = await launchSettings({ ...settingsInput, applyDelay: 0 });
    await waitForTx(provider, await signAndSubmit(launch.built));
    const settings = new ProtocolSettings({
      ...settingsInput,
      deployment: launch.deployment,
    });
    expect(await settings.read()).toEqual({ paused: false, pending: null });

    const senderContract = new StreamContract({
      provider,
      network,
      wallet: sender.wallet,
      settings: settings.ref,
      treasuryAddress: sender.address,
      createFeeBps: 75,
      validityWindowMs: 120_000,
    });
    const recipientContract = new StreamContract({
      provider,
      network,
      wallet: recipient.wallet,
      settings: settings.ref,
      treasuryAddress: sender.address,
      createFeeBps: 75,
      validityWindowMs: 120_000,
    });

    const recipientPkh = deserializeAddress(recipient.address).pubKeyHash;
    expect(recipientPkh).toBeTruthy();
    const total = 300_000_000; // 300 ADA; the 0.75% fee (2.25 ADA) is charged.

    // --- Create ---------------------------------------------------------
    // Five minutes: the partial claim and the cancel must stay well inside the
    // stream so the cancellation is partial, not a full payout.
    const create = await senderContract.createStream({
      recipientPkh: recipientPkh!,
      totalLovelace: total,
      durationMs: 300_000,
    });
    await waitForTx(provider, await signAndSubmit(create), sender.address);

    const streamUtxo = await senderContract.getStreamUtxo(create.txHash);
    expect(streamUtxo, "the create tx should produce a stream UTxO").toBeDefined();
    const stream = senderContract.decodeStream(streamUtxo!);
    expect(stream.total).toBe(total);
    expect(stream.recipient).toBe(recipientPkh);
    expect(stream.withdrawn).toBe(0);

    // --- Partial claim --------------------------------------------------
    // The validator freezes "now" at the lower bound of the validity range,
    // so the off-chain code subtracts a 60s margin. Pass the intended time
    // explicitly once the chain has reached it (deterministic partial claim).
    await waitUntil(provider, stream.start + 5_000);
    const claim = await recipientContract.claimStream(
      streamUtxo!,
      recipient.address,
      stream.start + 5_000,
    );
    await waitForTx(provider, await signAndSubmit(claim), recipient.address);

    const nextUtxo = await recipientContract.getStreamUtxo(claim.txHash);
    expect(nextUtxo, "the claim should keep the stream open").toBeDefined();
    const next = recipientContract.decodeStream(nextUtxo!);
    expect(next.withdrawn).toBeGreaterThan(0);
    expect(next.withdrawn).toBeLessThan(total);

    // --- Malicious cancel: forged lower bound, no payment ----------------
    // A sender that bypasses the app can set lower = stream.start (where
    // nothing accrued) and upper = now, then pay the worker 0. The validator
    // settles at the upper bound, so this tx must be rejected.
    const script = senderContract.getScripts();
    const receipt = streamReceipt({
      sender: next.sender,
      recipient: next.recipient,
      total: next.total,
      start: next.start,
      end: next.end,
      seedTx: next.seedTx,
      seedIndex: next.seedIndex,
    });
    const nftUnit = `${script.nftPolicyId}${receipt}`;
    const held = nextUtxo!.output.amount.find((asset) => asset.unit === nftUnit)?.quantity ?? "0";
    const forgedValidity = {
      from: next.start,
      until: (await chainTime(provider)) + 60_000,
    };
    const malicious = await new TxBuilder({
      network,
      provider,
      evaluator: null,
    }).build(
      [
        validity(forgedValidity),
        guard.pubKey({ keyHash: next.sender, label: "sender" }),
        spend.plutus({
          utxo: nextUtxo!,
          script: { code: script.code, version: "V3" },
          redeemer: { data: mConStr1([]), exUnits: EX_UNITS },
          label: "stream",
        }),
        mint.plutus({
          script: { code: script.nftCode, version: "V3" },
          redeemer: { data: mConStr1([]), exUnits: EX_UNITS },
          assets: { [receipt]: -BigInt(held) },
          label: "stream-nft-burn",
        }),
      ],
      { payer: sender.wallet },
    );
    await malicious.sign();
    await expect(malicious.submit()).rejects.toThrow();
    expect(
      await senderContract.getStreamUtxo(claim.txHash),
      "the rejected cancel must not consume the stream",
    ).toBeDefined();

    // --- Cancel ---------------------------------------------------------
    await waitUntil(provider, stream.start + 10_000);
    const cancel = await senderContract.cancelStream(
      nextUtxo!,
      recipient.address,
      stream.start + 10_000,
    );
    await waitForTx(provider, await signAndSubmit(cancel), sender.address);
    expect(await senderContract.getStreamUtxo(cancel.txHash)).toBeUndefined();

    // --- Claim final ----------------------------------------------------
    const finalCreate = await senderContract.createStream({
      recipientPkh: recipientPkh!,
      totalLovelace: total,
      durationMs: 10_000,
    });
    await waitForTx(provider, await signAndSubmit(finalCreate), sender.address);

    const finalUtxo = await senderContract.getStreamUtxo(finalCreate.txHash);
    expect(finalUtxo).toBeDefined();
    const finalStream = senderContract.decodeStream(finalUtxo!);
    await waitUntil(provider, finalStream.end);

    const finalClaim = await recipientContract.claimStream(finalUtxo!, recipient.address);
    await waitForTx(provider, await signAndSubmit(finalClaim), recipient.address);
    expect(await recipientContract.getStreamUtxo(finalClaim.txHash)).toBeUndefined();

    // --- Pause: create is rejected, claim would still work --------------
    // Backdate the proposal's validity start by 120s so its 180s TTL ends
    // ~60s from now; the ledger still accepts the proposal (the current slot
    // is inside the range) and the test doesn't wait the full TTL.
    const pausedAt = (await chainTime(provider)) - 120_000;
    const pause = await settings.proposePaused(true, pausedAt);
    await waitForTx(provider, await signAndSubmit(pause.built));
    await waitUntil(provider, pause.applyAfter);
    await waitForTx(provider, await signAndSubmit(await settings.apply()));
    expect(await settings.read()).toEqual({ paused: true, pending: null });

    await expect(
      senderContract.createStream({
        recipientPkh: recipientPkh!,
        totalLovelace: total,
        durationMs: 60_000,
      }),
    ).rejects.toThrow();

    // --- Unpause: creation works again ----------------------------------
    const unpausedAt = (await chainTime(provider)) - 120_000;
    const unpause = await settings.proposePaused(false, unpausedAt);
    await waitForTx(provider, await signAndSubmit(unpause.built));
    await waitUntil(provider, unpause.applyAfter);
    await waitForTx(provider, await signAndSubmit(await settings.apply()));
    expect(await settings.read()).toEqual({ paused: false, pending: null });

    const afterUnpause = await senderContract.createStream({
      recipientPkh: recipientPkh!,
      totalLovelace: total,
      durationMs: 60_000,
    });
    await waitForTx(provider, await signAndSubmit(afterUnpause), sender.address);
    expect(await senderContract.getStreamUtxo(afterUnpause.txHash)).toBeDefined();
  }, 600_000);
});
