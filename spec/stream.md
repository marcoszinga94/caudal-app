# Stream protocol

## Overview

A **company** locks a salary at a script address together with a unique
**receipt NFT**. The locked amount accrues linearly, second by second, until
the **worker** claims it. The worker can claim at any time; each claim pays the
accrued amount and leaves the rest running. The company can cancel; the worker
receives what has accrued and the rest returns to the company. When the stream
ends, the worker can claim the remainder, burn the receipt and close the stream
without depending on the company.

An **admin** can pause the protocol through a Settings instance of the
[contracts-library](https://github.com/input-output-hk/contracts-library)
(beta). Pausing stops **new** streams; claims, final claims and cancellations
keep working.

## Actors

| Actor   | Role                                                               |
| ------- | ------------------------------------------------------------------ |
| Company | Opens the stream: locks the total and pays the creation fee.       |
| Worker  | Claims the accrued amount; can close the stream at the end.        |
| Admin   | Owns the Settings instance: proposes and applies `pause_protocol`. |

## Assets

- **Receipt NFT**: one token of the `stream_nft` policy per stream.
  - Its asset name is the hash of the immutable datum fields plus the **seed
    UTxO** consumed at creation.
  - Because a UTxO can only be spent once, two streams cannot share a receipt.
- **Stream value**: lovelace locked at the `stream` script address, plus the
  receipt NFT. No other assets are accepted: anything else would be trapped.

## Validators

### `stream_nft` (minting policy)

Parameters:

- `treasury: VerificationKeyHash`: receives the creation fee.
- `fee_bps: Int`: creation fee in basis points (75 = 0.75%).
- `settings_policy: PolicyId`: policy of the Settings NFT.
- `settings_token_name: AssetName`: asset name of the Settings NFT.

Redeemer: `Action = Mint | Burn` (`Mint` = constructor 0, `Burn` = constructor 1).

Rules for `Mint`:

1. Exactly one token of this policy is minted.
2. Exactly one output carries that token, with an inline `StreamDatum`.
3. `withdrawn == 0`, `start < end`, `total >= 10 ADA`.
4. `total == lovelace(output)` and `asset_name == receipt(datum)`.
5. The output contains only ADA and this policy's token.
6. The `sender` signs the transaction.
7. The seed UTxO from the datum is an input of the transaction.
8. The Settings reference input exists and `pause_protocol == false`.
9. The treasury receives the fee, or the fee is waived when it would be below
   the minimum output.

`Burn` only requires a negative amount of this policy's token.

### `stream` (spending validator)

Parameters:

- `nft_policy: PolicyId`: policy of the receipt NFT.
- `fee_bps: Int`: fee charged on claims/cancels (this deployment uses 0).
- `treasury: VerificationKeyHash`: receives the fee.

Datum: `StreamDatum` = `Constr 0 [sender, recipient, total, start, end,
withdrawn, seed_tx, seed_index]`.

Redeemer: `Action = Claim | Cancel | ClaimFinal` (constructors 0, 1, 2).

`Claim` (worker signs):

1. The spent UTxO carries the receipt NFT.
2. The input contains only ADA and the receipt policy.
3. `delta = accrued(now) - withdrawn > 0`.
4. The worker signs.
5. Exactly one continuation at the same script address, with the same receipt
   NFT and datum fields, and `withdrawn = accrued(now)`.
6. `lovelace(next) = lovelace(spent) - delta`.
7. The worker receives at least `delta - fee`; the treasury at least `fee`.

`Cancel` (company signs):

1. The spent UTxO carries the receipt NFT.
2. The company signs.
3. Both validity bounds are finite and `upper - lower <= 30 minutes`.
4. `now = upper`, not the lower bound. The ledger guarantees the real
   validation time is inside `[lower, upper]`, so `upper >= now`; settling at
   the upper prevents a forged lower bound from underpaying the worker.
5. There is no continuation at the script address.
6. All receipt tokens are burned and no output keeps them.
7. The worker receives at least `owed - fee`; the treasury at least `fee`,
   where `owed = accrued(upper) - withdrawn`.
8. The remainder returns to the company as change.

The company may overpay up to the window width (the app uses 5 minutes; the
on-chain maximum is 30 minutes). That is the cost of never underpaying without
requiring a worker signature.

`ClaimFinal` (worker signs, after `end`):

1. `now >= end`.
2. The worker signs.
3. There is no continuation at the script address.
4. The receipt is burned and no output keeps it.
5. The worker receives at least `owed - fee`; the treasury at least `fee`.

## Transactions

### Open

Inputs: a wallet seed UTxO and enough wallet UTxOs for the total + fee.
Outputs: the stream UTxO (total + receipt NFT, inline datum) and the treasury
fee (if any). Mint: `+1` receipt. Reference input: the Settings UTxO.

### Claim

Inputs: the stream UTxO. Outputs: the worker's payment and the stream
continuation (remaining value + receipt NFT, updated datum). No mint.

### Cancel

Inputs: the stream UTxO. Outputs: the worker's payment (if any) and the
company's change. Mint: `-1` receipt. No continuation.

### Claim final

Inputs: the stream UTxO. Outputs: the worker's payment. Mint: `-1` receipt. No
continuation.

## Invariants

- Only the worker can claim; only the company can cancel.
- A cancellation never pays less than what has accrued at the real chain time:
  it settles at the finite upper bound of a bounded validity window.
- A stream cannot exist without a unique receipt NFT.
- The receipt cannot be reused: it is preserved on claims and burned on
  cancellation/final claim.
- The continuation preserves all immutable datum fields and updates only
  `withdrawn`.
- The value of the continuation is exactly the previous value minus the
  amount paid.
- Claims and final claims never read the pause flag: the worker can always
  withdraw what has accrued.
- A stream cannot be opened while the protocol is paused.
