use cardano/assets.{AssetName, PolicyId}
use cardano/transaction.{Transaction}
use contracts_library/settings/utils.{get_settings_datum}

// This module only *reads* the Settings UTxO. The Settings validator itself is
// not compiled here and is not in blueprint/plutus.json: it ships precompiled in
// the `@contracts-library/meshjs` npm package. Its initial deployment uses the
// contracts-library CLI (not part of this repo); afterwards the admin panel can
// propose and apply the pause on-chain.
//
// The stream policy is bound to that deployment's settings NFT through the
// `stream_nft` validator's parameters.

/// The protocol-wide settings stored in the contracts-library Settings UTxO
/// (its datum's `current` field). A single-field record encodes as
/// `Constr(0, [_])`, the shape the library's `settings_typed` validator
/// requires (the variant this project deploys). To hold more settings, wrap
/// them in that single field (e.g. `ProtocolSettings { params: Params }`), or
/// build your own Settings validator with contracts-library-aiken.
pub type ProtocolSettings {
  pause_protocol: Bool,
}

/// Read the settings from the transaction's reference input that holds the
/// settings NFT. Fails if that reference input is missing or malformed.
/// `settings_policy` and `settings_token_name` must come from validator
/// parameters, never from a datum or redeemer.
pub fn read(
  tx: Transaction,
  settings_policy: PolicyId,
  settings_token_name: AssetName,
) -> ProtocolSettings {
  let datum = get_settings_datum(tx, settings_policy, settings_token_name)
  expect settings: ProtocolSettings = datum.current
  settings
}
