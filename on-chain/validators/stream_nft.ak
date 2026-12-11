use aiken/collection/dict
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/address.{Address, from_script, from_verification_key}
use cardano/assets.{
  AssetName, Lovelace, PolicyId, ada_policy_id, add, from_asset, from_lovelace,
  lovelace_of, policies, quantity_of,
}
use cardano/transaction.{InlineDatum, NoDatum, Output, Transaction, placeholder}
use helpers.{mock_input, mock_output_reference, with_settings}
use protocol_settings
use stream_types.{StreamDatum, outputs_to, receipt, sum_lovelace}

// Policy de creación de streams.
//
// Emite un NFT de recibo por cada apertura. El token name es el hash de los
// campos inmutables del datum más el UTxO semilla que se consume al crear, así
// que dos streams no pueden compartir identidad: el seed no se puede gastar dos
// veces y el name queda atado a ese input.
//
// La policy exige:
//   - exactamente un token de su propia policy;
//   - que el output con el token tenga un datum de stream válido;
//   - `withdrawn == 0`, `total == lovelace(output)` y `start < end`;
//   - un UTxO semilla que sea input de esta transacción (última pieza de la
//     unicidad del recibo);
//   - firma del `sender` del datum;
//   - output a tesorería por la comisión (o sin fee si no llega al mínimo);
//   - que el protocolo no esté pausado (la pausa frena aperturas, nunca cobros).
//
// No necesita la dirección del script de stream: no hay dependencia circular.

pub type Action {
  Mint
  Burn
}

const min_treasury_output = 1_500_000

const min_stream_lovelace = 10_000_000

validator stream_nft(
  treasury: VerificationKeyHash,
  fee_bps: Int,
  settings_policy: PolicyId,
  settings_token_name: AssetName,
) {
  mint(redeemer: Action, policy_id: PolicyId, tx: Transaction) {
    let Transaction { mint, inputs, outputs, extra_signatories, .. } = tx
    expect [Pair(asset_name, amount)] = mint
      |> assets.tokens(policy_id)
      |> dict.to_pairs()

    when redeemer is {
      Mint -> {
        expect amount == 1

        // El output que recibe el NFT es la stream.
        let candidates = list.filter(
          outputs,
          fn(output) { quantity_of(output.value, policy_id, asset_name) == 1 },
        )
        expect [output] = candidates
        expect InlineDatum(raw) = output.datum
        expect stream: StreamDatum = raw

        expect stream.withdrawn == 0
        expect stream.start < stream.end
        expect stream.total >= min_stream_lovelace
        expect lovelace_of(output.value) == stream.total
        expect asset_name == receipt(stream)

        // El UTxO de la stream solo puede llevar ADA y el NFT de recibo.
        // Cualquier otro token quedaría atrapado: el validador de stream
        // rechaza gastar entradas con políticas ajenas.
        expect
          list.all(
            policies(output.value),
            fn(policy) { policy == ada_policy_id || policy == policy_id },
          )
        expect list.has(extra_signatories, stream.sender)

        // El seed declarado en el datum tiene que ser un input de esta tx.
        expect
          list.any(
            inputs,
            fn(input) {
              input.output_reference.transaction_id == stream.seed_tx && input.output_reference.output_index == stream.seed_index
            },
          )

        let settings = protocol_settings.read(
          tx,
          settings_policy,
          settings_token_name,
        )
        expect !settings.pause_protocol

        let fee = stream.total * fee_bps / 10_000
        let required = if fee >= min_treasury_output {
          fee
        } else {
          0
        }
        let paid = sum_lovelace(outputs_to(tx, treasury))
        expect paid >= required
        True
      }

      Burn -> amount < 0
    }
  }

  else(_) {
    fail
  }
}

// --------------------------------- TESTS --------------------------------------

const script_hash = #"22222222222222222222222222222222222222222222222222222222"

const sender_pkh: VerificationKeyHash =
  #"33333333333333333333333333333333333333333333333333333333"

const recipient_pkh: VerificationKeyHash =
  #"44444444444444444444444444444444444444444444444444444444"

const treasury_pkh: VerificationKeyHash =
  #"55555555555555555555555555555555555555555555555555555555"

const other_pkh: VerificationKeyHash =
  #"66666666666666666666666666666666666666666666666666666666"

const test_policy_id: PolicyId =
  #"77777777777777777777777777777777777777777777777777777777"

const other_policy: PolicyId =
  #"88888888888888888888888888888888888888888888888888888888"

const seed_tx: ByteArray =
  #"0000000000000000000000000000000000000000000000000000000000000000"

const seed_index = 2

const test_fee_bps = 75

fn script_address() -> Address {
  from_script(script_hash)
}

fn mint_datum() -> StreamDatum {
  StreamDatum {
    sender: sender_pkh,
    recipient: recipient_pkh,
    total: 600_000_000,
    start: 1_000,
    end: 2_000,
    withdrawn: 0,
    seed_tx,
    seed_index,
  }
}

fn stream_output(datum: StreamDatum, amount: Lovelace) -> Output {
  Output {
    address: script_address(),
    value: from_lovelace(amount) |> add(test_policy_id, receipt(datum), 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn token_output(datum: StreamDatum, amount: Lovelace, name: AssetName) -> Output {
  Output {
    address: script_address(),
    value: from_lovelace(amount) |> add(test_policy_id, name, 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn treasury_output(amount: Lovelace) -> Output {
  Output {
    address: from_verification_key(treasury_pkh),
    value: from_lovelace(amount),
    datum: NoDatum,
    reference_script: None,
  }
}

fn run_mint_with(
  outputs: List<Output>,
  signers: List<VerificationKeyHash>,
  amount: Int,
  paused: Bool,
) -> Bool {
  let datum = mint_datum()
  let tx = Transaction {
    ..placeholder,
    inputs: [mock_input(mock_output_reference(seed_index))],
    outputs,
    extra_signatories: signers,
    mint: from_asset(test_policy_id, receipt(datum), amount),
  }
    |> with_settings(paused)
  stream_nft.mint(
    treasury_pkh,
    test_fee_bps,
    helpers.test_settings_policy,
    helpers.test_settings_token_name,
    Mint,
    test_policy_id,
    tx,
  )
}

fn run_mint(
  outputs: List<Output>,
  signers: List<VerificationKeyHash>,
  amount: Int,
) -> Bool {
  run_mint_with(outputs, signers, amount, False)
}

test mint_creates_a_stream_and_pays_the_fee() {
  let datum = mint_datum()
  run_mint(
    [stream_output(datum, 600_000_000), treasury_output(4_500_000)],
    [sender_pkh],
    1,
  )
}

test burn_succeeds() {
  let tx = Transaction {
    ..placeholder,
    mint: from_asset(test_policy_id, receipt(mint_datum()), -1),
  }
  stream_nft.mint(
    treasury_pkh,
    test_fee_bps,
    helpers.test_settings_policy,
    helpers.test_settings_token_name,
    Burn,
    test_policy_id,
    tx,
  )
}

test fail_mint_when_paused() fail {
  let datum = mint_datum()
  run_mint_with(
    [stream_output(datum, 600_000_000), treasury_output(4_500_000)],
    [sender_pkh],
    1,
    True,
  )
}

test fail_mint_without_seed() fail {
  let datum = mint_datum()
  let tx = Transaction {
    ..placeholder,
    outputs: [stream_output(datum, 600_000_000), treasury_output(4_500_000)],
    extra_signatories: [sender_pkh],
    mint: from_asset(test_policy_id, receipt(datum), 1),
  }
    |> with_settings(False)
  stream_nft.mint(
    treasury_pkh,
    test_fee_bps,
    helpers.test_settings_policy,
    helpers.test_settings_token_name,
    Mint,
    test_policy_id,
    tx,
  )
}

test fail_mint_without_sender_signature() fail {
  let datum = mint_datum()
  run_mint(
    [stream_output(datum, 600_000_000), treasury_output(4_500_000)],
    [other_pkh],
    1,
  )
}

test fail_mint_without_fee() fail {
  let datum = mint_datum()
  run_mint([stream_output(datum, 600_000_000)], [sender_pkh], 1)
}

test fail_mint_with_wrong_total() fail {
  let datum = mint_datum()
  run_mint(
    [stream_output(datum, 599_000_000), treasury_output(4_500_000)],
    [sender_pkh],
    1,
  )
}

test fail_mint_with_withdrawn() fail {
  let datum = StreamDatum { ..mint_datum(), withdrawn: 1 }
  run_mint(
    [stream_output(datum, 600_000_000), treasury_output(4_500_000)],
    [sender_pkh],
    1,
  )
}

test fail_mint_with_invalid_range() fail {
  let datum = StreamDatum { ..mint_datum(), start: 2_000, end: 2_000 }
  run_mint(
    [stream_output(datum, 600_000_000), treasury_output(4_500_000)],
    [sender_pkh],
    1,
  )
}

test fail_mint_without_output() fail {
  run_mint([treasury_output(4_500_000)], [sender_pkh], 1)
}

test fail_mint_with_wrong_receipt() fail {
  let datum = mint_datum()
  run_mint(
    [token_output(datum, 600_000_000, "otro"), treasury_output(4_500_000)],
    [sender_pkh],
    1,
  )
}

test fail_mint_with_extra_token() fail {
  let datum = mint_datum()
  let output =
    Output {
      address: script_address(),
      value: from_lovelace(600_000_000)
        |> add(test_policy_id, receipt(datum), 1)
        |> add(other_policy, "otro", 1),
      datum: InlineDatum(datum),
      reference_script: None,
    }
  run_mint([output, treasury_output(4_500_000)], [sender_pkh], 1)
}

test fail_mint_with_two_tokens() fail {
  let datum = mint_datum()
  run_mint(
    [stream_output(datum, 600_000_000), treasury_output(4_500_000)],
    [sender_pkh],
    2,
  )
}

test fail_mint_without_datum() fail {
  let datum = mint_datum()
  let tx = Transaction {
    ..placeholder,
    inputs: [mock_input(mock_output_reference(seed_index))],
    outputs: [
      Output {
        address: script_address(),
        value: from_lovelace(600_000_000)
          |> add(test_policy_id, receipt(datum), 1),
        datum: NoDatum,
        reference_script: None,
      },
      treasury_output(4_500_000),
    ],
    extra_signatories: [sender_pkh],
    mint: from_asset(test_policy_id, receipt(datum), 1),
  }
    |> with_settings(False)
  stream_nft.mint(
    treasury_pkh,
    test_fee_bps,
    helpers.test_settings_policy,
    helpers.test_settings_token_name,
    Mint,
    test_policy_id,
    tx,
  )
}
