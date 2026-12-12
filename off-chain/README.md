# Off-chain — Caudal stream

MeshJS bindings and a small CLI for the Caudal stream protocol. The on-chain
blueprint is bundled at build time from `../blueprint/plutus.json`; the same
code runs against a local Yaci devnet or a public provider.

## Commands

```bash
just build          # tsc → dist/
just test           # Vitest; the devnet E2E runs when INDEXER_URL is set
just settings-init  # launch the Settings instance and save settings.json
just pause
just unpause
just create <recipientAddress> <lovelace> [days]
just claim <createTxHash>
just cancel <createTxHash> <recipientAddress>
just passport-verify <passport.json>
```

## Configuration

The CLI reads the shared `../.env` first (network and devnet connection), then
`.env.local` and `.env` in this directory. See `.env.example`.

- `INDEXER_URL` set → local Yaci devnet; `MNEMONIC` funds a test wallet.
- `INDEXER_URL` empty → Demeter/Blockfrost-compatible API; `DEMETER_API_KEY`
  and `MNEMONIC` are required.
- `PUBLIC_TREASURY_ADDRESS` (optional) → address that receives the creation
  fee. If empty, the CLI uses the signing wallet's address.
- `PUBLIC_CREATE_FEE_BPS` (optional, default 75) → creation fee in basis points.

Never use a wallet with real funds. `settings.json`, `dist/` and the generated
blueprint are gitignored.

## Payroll Passport

`passport verify` checks a signed proof of income produced by the Caudal app.
It needs no wallet, no mnemonic and no network access:

```bash
just passport-verify passport.json
just passport-verify passport.json --network preprod --script addr_test1… --policy 6a3fc04e…
```

The command verifies the CIP-30/CIP-8 signature, optionally checks the network,
stream script and receipt policy, and prints the signed metrics. It exits with
code 1 when the signature or the binding fails. The public verifier in the app
also recomputes the metrics from the chain; the CLI is the minimal offline
check a third party can embed in a backend or a CI job.
