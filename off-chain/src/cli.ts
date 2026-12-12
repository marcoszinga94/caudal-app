import { deserializeAddress } from "@meshsdk/core";
import { readFileSync } from "node:fs";

import {
  createStreamContractFromEnv,
  createWalletFromEnv,
  DEPLOYMENT_FILE,
  loadDeployment,
  loadEnv,
  resolveNetwork,
  saveDeployment,
  topupOnDevnet,
  waitForTx,
  waitUntil,
  type StreamEnv,
} from "./node.js";
import {
  parsePassportEnvelope,
  passportSummary,
  verifyPassportEnvelope,
  type PassportExpected,
} from "./passport.js";
import { launchSettings } from "./settings.js";
import { DAY_MS, hasBundledBlueprint } from "./stream.js";

// Runnable entry point for `just dev`, `npm start` and the off-chain Justfile.
// It submits real transactions when the blueprint is bundled and the required
// environment variables are present, and prints guidance otherwise.
//
//   npm start                                  # status
//   npx tsx src/cli.ts settings-init [delay]   # launch Settings
//   npx tsx src/cli.ts pause | unpause         # propose + apply the pause flag
//   npx tsx src/cli.ts create <recipient> <lovelace> [days]
//   npx tsx src/cli.ts claim <createTxHash>
//   npx tsx src/cli.ts cancel <createTxHash> <recipientAddress>

async function printStatus(): Promise<void> {
  if (!hasBundledBlueprint()) {
    console.log("No blueprint bundled.");
    console.log("Build the on-chain component first:  just -f ../on-chain/Justfile build");
    return;
  }

  const env = loadEnv();
  if (!env.ok) {
    console.log("To submit transactions, set the following (see .env.example):");
    for (const key of env.missing) console.log(`  - ${key}`);
    return;
  }

  const deployment = loadDeployment();
  if (deployment === null) {
    console.log("Environment ready. No Settings instance yet; launch one with:");
    console.log("  just settings-init");
    return;
  }

  const { contract, settings } = await createStreamContractFromEnv({
    env: env.env,
    deployment,
  });
  const scripts = contract.getScripts();
  console.log("Caudal stream scripts:");
  console.log(`  policy:  ${scripts.nftPolicyId}`);
  console.log(`  hash:    ${scripts.hash}`);
  console.log(`  address: ${scripts.address}`);
  console.log("");

  try {
    const state = await settings.read();
    console.log(`Settings: pause_protocol = ${state.paused}`);
    if (state.pending) {
      const at = new Date(state.pending.applyAfter).toISOString();
      console.log(`  pending: pause_protocol = ${state.pending.paused} (apply after ${at})`);
    }
  } catch (error) {
    console.log(error instanceof Error ? error.message : String(error));
  }
}

function requireEnv(): StreamEnv {
  if (!hasBundledBlueprint()) {
    throw new Error(
      "No blueprint bundled. Build on-chain first: " + "just -f ../on-chain/Justfile build",
    );
  }
  const env = loadEnv();
  if (!env.ok) {
    throw new Error(`Missing required configuration: ${env.missing.join(", ")}. See .env.example.`);
  }
  return env.env;
}

async function connect() {
  const env = requireEnv();
  const deployment = loadDeployment();
  if (deployment === null) {
    throw new Error(
      `No Settings instance (${DEPLOYMENT_FILE} missing). Launch one first: ` +
        "just settings-init",
    );
  }
  return createStreamContractFromEnv({ env, deployment });
}

async function settingsInit(applyDelay: number): Promise<void> {
  const env = requireEnv();
  const { wallet, provider } = await createWalletFromEnv(env);
  const address = await wallet.getChangeAddress();

  if (await topupOnDevnet(provider, address, "10000")) {
    console.log(`Funded ${address.slice(0, 20)}… from the devnet faucet.`);
  }

  const { built, deployment } = await launchSettings({
    provider,
    wallet,
    network: await resolveNetwork(env, provider),
    applyDelay,
  });
  await built.sign();
  await built.submit();
  await waitForTx(provider, built.txHash, address);
  saveDeployment(deployment);

  console.log("Settings launched with pause_protocol = false.");
  console.log(`  tx: ${built.txHash}`);
  console.log(`  saved to ${DEPLOYMENT_FILE}; streams are bound to it.`);
}

async function setPaused(paused: boolean): Promise<void> {
  const { settings, provider, wallet } = await connect();
  const address = await wallet.getChangeAddress();

  const state = await settings.read();
  if (state.paused === paused && state.pending === null) {
    console.log(`Already pause_protocol = ${paused}; nothing to do.`);
    return;
  }

  let applyAfter: number;
  if (state.pending?.paused === paused) {
    applyAfter = state.pending.applyAfter;
    console.log(`pause_protocol = ${paused} is already proposed; applying it.`);
  } else {
    const proposal = await settings.proposePaused(paused);
    await proposal.built.sign();
    await proposal.built.submit();
    await waitForTx(provider, proposal.built.txHash, address);
    console.log(`Proposed pause_protocol = ${paused}.`);
    console.log(`  tx: ${proposal.built.txHash}`);
    applyAfter = proposal.applyAfter;
  }

  console.log(`Waiting until ${new Date(applyAfter).toISOString()} to apply it…`);
  await waitUntil(provider, applyAfter);

  const apply = await settings.apply();
  await apply.sign();
  await apply.submit();
  await waitForTx(provider, apply.txHash, address);
  console.log(`Applied: pause_protocol = ${paused}.`);
  console.log(`  tx: ${apply.txHash}`);
}

async function create(recipient: string, lovelace: string, days: string): Promise<void> {
  const total = Number(lovelace);
  const durationDays = Number(days);
  if (!Number.isSafeInteger(total) || total <= 0) {
    throw new Error("usage: create <recipient> <lovelace> [days]");
  }
  if (!Number.isSafeInteger(durationDays) || durationDays < 1) {
    throw new Error("days must be a positive integer");
  }

  const { pubKeyHash } = deserializeAddress(recipient);
  if (!pubKeyHash) {
    throw new Error("The recipient must be a payment (key) address");
  }

  const { contract, wallet, provider } = await connect();
  const address = await wallet.getChangeAddress();
  if (await topupOnDevnet(provider, address, "10000")) {
    console.log(`Funded ${address.slice(0, 20)}… from the devnet faucet.`);
  }

  const built = await contract.createStream({
    recipientPkh: pubKeyHash,
    totalLovelace: total,
    durationMs: durationDays * DAY_MS,
  });
  await built.sign();
  await built.submit();
  await waitForTx(provider, built.txHash, address);

  console.log(`Stream created for ${lovelace} lovelace during ${days} day(s).`);
  console.log(`  tx: ${built.txHash}`);
  console.log("Claim it with:");
  console.log(`  just claim ${built.txHash}`);
}

async function claim(txHash: string): Promise<void> {
  const { contract, wallet, provider } = await connect();
  const utxo = await contract.getStreamUtxo(txHash);
  if (!utxo) throw new Error(`No stream UTxO found in tx ${txHash}`);

  const address = await wallet.getChangeAddress();
  if (await topupOnDevnet(provider, address, "10000")) {
    console.log(`Funded ${address.slice(0, 20)}… from the devnet faucet.`);
  }

  const built = await contract.claimStream(utxo, address);
  await built.sign();
  await built.submit();
  await waitForTx(provider, built.txHash, address);
  console.log("Stream claimed.");
  console.log(`  tx: ${built.txHash}`);
}

async function cancel(txHash: string, recipient: string): Promise<void> {
  const { contract, wallet, provider } = await connect();
  const utxo = await contract.getStreamUtxo(txHash);
  if (!utxo) throw new Error(`No stream UTxO found in tx ${txHash}`);

  const address = await wallet.getChangeAddress();
  if (await topupOnDevnet(provider, address, "10000")) {
    console.log(`Funded ${address.slice(0, 20)}… from the devnet faucet.`);
  }

  const built = await contract.cancelStream(utxo, recipient);
  await built.sign();
  await built.submit();
  await waitForTx(provider, built.txHash, address);
  console.log("Stream cancelled; the accrued amount was paid to the recipient.");
  console.log(`  tx: ${built.txHash}`);
}

async function passportVerify(file: string, flags: string[]): Promise<void> {
  if (!file) {
    throw new Error(
      "usage: passport verify <file.json> [--network preprod|mainnet] [--script <address>] [--policy <policyId>]",
    );
  }

  const expected: PassportExpected = {};
  const cleanFlags = flags[0] === "--" ? flags.slice(1) : flags;
  for (let index = 0; index < cleanFlags.length; index += 2) {
    const flag = cleanFlags[index];
    const value = cleanFlags[index + 1];
    if (!value) throw new Error(`Missing value for ${flag}`);
    if (flag === "--network") {
      if (value !== "preprod" && value !== "mainnet") {
        throw new Error("--network must be preprod or mainnet");
      }
      expected.network = value;
    } else if (flag === "--script") {
      expected.scriptAddress = value;
    } else if (flag === "--policy") {
      expected.receiptPolicy = value;
    } else {
      throw new Error(`Unknown flag ${flag}`);
    }
  }

  const envelope = parsePassportEnvelope(readFileSync(file, "utf8"));
  const result = await verifyPassportEnvelope(envelope, expected);

  console.log("Caudal Payroll Passport");
  console.log("");
  for (const line of passportSummary(envelope)) console.log(`  ${line}`);
  console.log("");
  console.log(`Signature: ${result.signature}`);
  if (Object.keys(expected).length === 0) {
    console.log("Binding:   not checked (pass --network/--script/--policy)");
  } else {
    console.log(
      `Binding:   network=${result.binding.network} script=${result.binding.script} policy=${result.binding.policy} worker=${result.binding.worker}`,
    );
  }
  if (result.errors.length > 0) {
    console.log(`Errors:    ${result.errors.join(", ")}`);
    process.exitCode = 1;
  }
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);

  switch (command) {
    case undefined:
    case "status":
      await printStatus();
      break;
    case "settings-init": {
      const delay = Number(args[0] ?? "0");
      if (!Number.isSafeInteger(delay) || delay < 0) {
        throw new Error("usage: settings-init [applyDelayMs]");
      }
      await settingsInit(delay);
      break;
    }
    case "pause":
      await setPaused(true);
      break;
    case "unpause":
      await setPaused(false);
      break;
    case "create": {
      const [recipient, lovelace, days = "30"] = args;
      if (!recipient || !lovelace) {
        throw new Error("usage: create <recipient> <lovelace> [days]");
      }
      await create(recipient, lovelace, days);
      break;
    }
    case "claim": {
      const [txHash] = args;
      if (!txHash) throw new Error("usage: claim <createTxHash>");
      await claim(txHash);
      break;
    }
    case "cancel": {
      const [txHash, recipient] = args;
      if (!txHash || !recipient) {
        throw new Error("usage: cancel <createTxHash> <recipientAddress>");
      }
      await cancel(txHash, recipient);
      break;
    }
    case "passport": {
      const [subcommand, file, ...flags] = args;
      if (subcommand !== "verify" || !file) {
        throw new Error(
          "usage: passport verify <file.json> [--network preprod|mainnet] [--script <address>] [--policy <policyId>]",
        );
      }
      await passportVerify(file, flags);
      break;
    }
    default:
      throw new Error(
        `Unknown command "${command}". Use status, settings-init, pause, unpause, create, claim, cancel or passport.`,
      );
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
