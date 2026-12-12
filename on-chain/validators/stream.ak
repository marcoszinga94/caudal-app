use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/interval.{Finite, Interval, after, between}
use cardano/address.{Address, from_script, from_verification_key}
use cardano/assets.{
  Lovelace, PolicyId, ada_policy_id, add, from_asset, from_lovelace, lovelace_of,
  policies, zero,
}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, placeholder,
}
use helpers.{mock_output_reference, with_settings}
use stream_types.{
  Action, Cancel, Claim, ClaimFinal, StreamDatum, accrued, continuations,
  find_input, nft_quantity, outputs_to, receipt, sum_lovelace,
}

// Stream de pago continuo con recibo NFT.
//
// La empresa bloquea un monto en este script con un datum que fija el
// trabajador, el total, el inicio y el fin. El monto se devenga por segundo y
// el trabajador retira cuando quiere; lo retirado se acumula en `withdrawn`.
// Cancelar paga lo devengado y devuelve el resto a la empresa. Al terminar,
// el trabajador puede usar `ClaimFinal` para cobrar todo y cerrar sin depender
// de la empresa.
//
// Cada stream lleva un NFT de recibo emitido por `stream_nft`. El token name es
// el hash de los campos inmutables del datum más un UTxO semilla que se consume
// al crear: como ese input no se puede gastar dos veces, el recibo es único.
// El validador exige el NFT en el input, lo preserva en la continuación y exige
// quemarlo al cerrar. Así una stream no puede crearse sin pasar por la policy.
//
// La pausa frena aperturas (la policy de mint la consulta) pero nunca bloquea
// cobros: el trabajador puede retirar lo devengado aunque el protocolo esté
// pausado.
//
// El validador no conoce la dirección del script: compara la dirección de la
// entrada gastada contra la de la salida que continúa el stream.
//
// El datum es `Constr 0 [sender, recipient, total, start, end, withdrawn,
// seed_tx, seed_index]`.
validator stream(
  nft_policy: PolicyId,
  fee_bps: Int,
  treasury: VerificationKeyHash,
) {
  spend(
    datum: Option<StreamDatum>,
    redeemer: Action,
    own_ref: OutputReference,
    tx: Transaction,
  ) {
    expect  
        Some(StreamDatum {
          sender,
          recipient,
          total,
          start,
          end,
          withdrawn,
          seed_tx,
          seed_index,
        })
      = datum

    let spent = find_input(tx.inputs, own_ref)
    let receipt_name = receipt(
      StreamDatum {
        sender,
        recipient,
        total,
        start,
        end,
        withdrawn,
        seed_tx,
        seed_index,
      },
    )
    let held = nft_quantity(spent.output.value, nft_policy, receipt_name)
    expect held >= 1

    // Solo ADA y el NFT de recibo. Cualquier otro token quedaría atrapado.
    expect
      list.all(
        policies(spent.output.value),
        fn(policy) { policy == ada_policy_id || policy == nft_policy },
      )

    // Claim y ClaimFinal usan el lower bound: el trabajador firma y la stream
    // sigue abierta, así que cobrar menos ahora no le hace perder el resto.
    // Cancel usa el upper bound: el ledger garantiza que el tiempo real de
    // validación no lo supera, así que no se puede subpagar al trabajador.
    let now = when redeemer is {
      Cancel -> finite_cancel_now(tx)
      _ -> finite_now(tx)
    }
    let accrued_now = accrued(total, start, end, now)

    when redeemer is {
      Claim -> {
        let delta = accrued_now - withdrawn
        let fee = delta * fee_bps / 10_000
        let to_recipient = delta - fee

        expect delta > 0
        expect list.has(tx.extra_signatories, recipient)

        // Un único continuador, en la misma dirección, con el estado nuevo y
        // el mismo NFT de recibo.
        expect [next] = continuations(tx, spent.output.address)
        expect nft_quantity(next.value, nft_policy, receipt_name) == held
        expect InlineDatum(raw) = next.datum
        expect next_stream: StreamDatum = raw
        expect
          next_stream == StreamDatum {
            sender,
            recipient,
            total,
            start,
            end,
            withdrawn: accrued_now,
            seed_tx,
            seed_index,
          }

        // Pagos al trabajador y a la tesorería.
        let paid_recipient = sum_lovelace(outputs_to(tx, recipient))
        let paid_treasury = sum_lovelace(outputs_to(tx, treasury))

        expect
          lovelace_of(next.value) == lovelace_of(spent.output.value) - delta
        expect paid_recipient >= to_recipient
        expect paid_treasury >= fee
        True
      }

      ClaimFinal -> {
        // Cobro final: solo cuando ya se devengó el total. Paga lo que queda,
        // quema el NFT y no deja continuación. No depende de la empresa ni de
        // la pausa.
        expect now >= end
        expect list.has(tx.extra_signatories, recipient)
        expect list.is_empty(continuations(tx, spent.output.address))
        expect nft_quantity(tx.mint, nft_policy, receipt_name) == -held
        expect
          list.all(
            tx.outputs,
            fn(output) {
              nft_quantity(output.value, nft_policy, receipt_name) == 0
            },
          )

        let owed = total - withdrawn
        let fee = owed * fee_bps / 10_000
        let to_recipient = owed - fee

        let paid_recipient = sum_lovelace(outputs_to(tx, recipient))
        let paid_treasury = sum_lovelace(outputs_to(tx, treasury))
        expect paid_recipient >= to_recipient
        expect paid_treasury >= fee
        True
      }

      Cancel -> {
        expect list.has(tx.extra_signatories, sender)
        expect list.is_empty(continuations(tx, spent.output.address))

        // Se quema todo el NFT de recibo: no se puede reutilizar en otra stream.
        expect nft_quantity(tx.mint, nft_policy, receipt_name) == -held
        expect
          list.all(
            tx.outputs,
            fn(output) {
              nft_quantity(output.value, nft_policy, receipt_name) == 0
            },
          )

        let owed = accrued_now - withdrawn
        let fee = owed * fee_bps / 10_000
        let to_recipient = owed - fee

        let paid_recipient = sum_lovelace(outputs_to(tx, recipient))
        let paid_treasury = sum_lovelace(outputs_to(tx, treasury))
        // El sobrante vuelve a la empresa como cambio de la transacción.
        expect paid_recipient >= to_recipient
        expect paid_treasury >= fee
        True
      }
    }
  }

  else(_) {
    fail
  }
}

/// El límite inferior de la validez de la transacción, en POSIX ms.
/// El contrato nunca usa el reloj local: si el bound no es finito, falla.
pub fn finite_now(tx: Transaction) -> Int {
  when tx.validity_range.lower_bound.bound_type is {
    Finite(now) -> now
    _ -> fail
  }
}

/// Ancho máximo aceptado para la ventana de validez de `Cancel` (30 minutos).
/// Acota el sobrepago: como se liquida al upper bound, una ventana arbitraria
/// permitiría pagar todo el stream aunque falte mucho para el final.
const max_cancel_validity_window_ms = 30 * 60_000

/// El límite superior de la validez de la transacción, en POSIX ms, para
/// `Cancel`. El ledger exige que el tiempo real de validación esté dentro del
/// intervalo, así que `upper >= ahora`: liquidar contra el upper nunca paga
/// menos de lo devengado al tiempo actual de la cadena.
///
/// Exige ambos bounds finitos y una ventana acotada. Sin el upper finito no
/// hay garantía de tiempo; sin la ventana, la empresa podría sobrepagar sin
/// límite (o usar un intervalo vacío).
pub fn finite_cancel_now(tx: Transaction) -> Int {
  let lower = when tx.validity_range.lower_bound.bound_type is {
    Finite(t) -> t
    _ -> fail
  }
  let upper = when tx.validity_range.upper_bound.bound_type is {
    Finite(t) -> t
    _ -> fail
  }
  expect upper >= lower
  expect upper - lower <= max_cancel_validity_window_ms
  upper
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

const nft_policy: PolicyId =
  #"77777777777777777777777777777777777777777777777777777777"

const seed_tx: ByteArray =
  #"8888888888888888888888888888888888888888888888888888888888888888"

const seed_index = 1

const fee_bps = 0

fn script_address() -> Address {
  from_script(script_hash)
}

fn base_datum() -> StreamDatum {
  StreamDatum {
    sender: sender_pkh,
    recipient: recipient_pkh,
    total: 1_000,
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
    value: from_lovelace(amount) |> add(nft_policy, receipt(datum), 1),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn plain_stream_output(datum: StreamDatum, amount: Lovelace) -> Output {
  Output {
    address: script_address(),
    value: from_lovelace(amount),
    datum: InlineDatum(datum),
    reference_script: None,
  }
}

fn output_to(pkh: VerificationKeyHash, amount: Lovelace) -> Output {
  Output {
    address: from_verification_key(pkh),
    value: from_lovelace(amount),
    datum: NoDatum,
    reference_script: None,
  }
}

fn run_with_datum_and_range(
  datum: StreamDatum,
  redeemer: Action,
  range: Interval,
  outputs: List<Output>,
  signers: List<VerificationKeyHash>,
  paused: Bool,
) -> Bool {
  let input_value = from_lovelace(1_000) |> add(nft_policy, receipt(datum), 1)
  let mint = when redeemer is {
    Claim -> zero
    ClaimFinal -> from_asset(nft_policy, receipt(datum), -1)
    Cancel -> from_asset(nft_policy, receipt(datum), -1)
  }
  let tx = Transaction {
    ..placeholder,
    inputs: [
      Input {
        output_reference: mock_output_reference(0),
        output: Output {
          address: script_address(),
          value: input_value,
          datum: InlineDatum(datum),
          reference_script: None,
        },
      },
    ],
    outputs,
    mint,
    extra_signatories: signers,
    validity_range: range,
  }
    |> with_settings(paused)
  stream.spend(
    nft_policy,
    fee_bps,
    treasury_pkh,
    Some(datum),
    redeemer,
    mock_output_reference(0),
    tx,
  )
}

fn run_with_range(
  redeemer: Action,
  range: Interval,
  outputs: List<Output>,
  signers: List<VerificationKeyHash>,
  paused: Bool,
) -> Bool {
  run_with_datum_and_range(
    base_datum(),
    redeemer,
    range,
    outputs,
    signers,
    paused,
  )
}

fn run(
  redeemer: Action,
  now: Int,
  outputs: List<Output>,
  signers: List<VerificationKeyHash>,
  paused: Bool,
) -> Bool {
  // Cancel liquida al upper bound y exige una ventana acotada; el resto sigue
  // usando el lower bound.
  let range = when redeemer is {
    Cancel -> between(now - 60_000, now)
    _ -> after(now)
  }
  run_with_range(redeemer, range, outputs, signers, paused)
}

test receipt_matches_offchain_vector() {
  // Vector calculado con Mesh `resolveDataHash(mConStr0([...]))`.
  receipt(base_datum()) == #"79da5f19e483092695960facc6926fc4996d815a9ddd69469cb8ebecb69a70bd"
}

test claim_pays_the_accrued_amount() {
  let datum = base_datum()
  run(
    Claim,
    1_500,
    [
      stream_output(StreamDatum { ..datum, withdrawn: 500 }, 500),
      output_to(recipient_pkh, 500),
    ],
    [recipient_pkh],
    False,
  )
}

test fail_claim_before_start() fail {
  let datum = base_datum()
  run(
    Claim,
    500,
    [plain_stream_output(datum, 1_000), output_to(recipient_pkh, 0)],
    [recipient_pkh],
    False,
  )
}

test claim_works_while_paused() {
  let datum = base_datum()
  run(
    Claim,
    1_500,
    [
      stream_output(StreamDatum { ..datum, withdrawn: 500 }, 500),
      output_to(recipient_pkh, 500),
    ],
    [recipient_pkh],
    True,
  )
}

test claim_final_pays_all_and_burns() {
  run(
    ClaimFinal,
    2_000,
    [output_to(recipient_pkh, 1_000)],
    [recipient_pkh],
    False,
  )
}

test claim_final_works_while_paused() {
  run(
    ClaimFinal,
    2_000,
    [output_to(recipient_pkh, 1_000)],
    [recipient_pkh],
    True,
  )
}

test fail_claim_final_before_end() fail {
  run(
    ClaimFinal,
    1_500,
    [output_to(recipient_pkh, 500)],
    [recipient_pkh],
    False,
  )
}

test fail_claim_final_keeps_stream_open() fail {
  let datum = base_datum()
  run(
    ClaimFinal,
    2_000,
    [stream_output(datum, 1_000), output_to(recipient_pkh, 1_000)],
    [recipient_pkh],
    False,
  )
}

test fail_claim_final_underpays_the_worker() fail {
  run(
    ClaimFinal,
    2_000,
    [output_to(recipient_pkh, 999)],
    [recipient_pkh],
    False,
  )
}

test fail_claim_final_without_burn() fail {
  let datum = base_datum()
  let tx = Transaction {
    ..placeholder,
    inputs: [
      Input {
        output_reference: mock_output_reference(0),
        output: stream_output(datum, 1_000),
      },
    ],
    outputs: [output_to(recipient_pkh, 1_000)],
    extra_signatories: [recipient_pkh],
    validity_range: after(2_000),
  }
    |> with_settings(False)
  stream.spend(
    nft_policy,
    fee_bps,
    treasury_pkh,
    Some(datum),
    ClaimFinal,
    mock_output_reference(0),
    tx,
  )
}

test fail_claim_by_third_party() fail {
  let datum = base_datum()
  run(
    Claim,
    1_500,
    [
      stream_output(StreamDatum { ..datum, withdrawn: 500 }, 500),
      output_to(recipient_pkh, 500),
    ],
    [other_pkh],
    False,
  )
}

test fail_claim_without_continuation() fail {
  run(Claim, 1_500, [output_to(recipient_pkh, 500)], [recipient_pkh], False)
}

test fail_claim_with_stale_datum() fail {
  let datum = base_datum()
  run(
    Claim,
    1_500,
    [
      // El continuador no actualiza `withdrawn`: permitiría cobrar dos veces.
      stream_output(datum, 500),
      output_to(recipient_pkh, 500),
    ],
    [recipient_pkh],
    False,
  )
}

test fail_claim_underpays_the_worker() fail {
  let datum = base_datum()
  run(
    Claim,
    1_500,
    [
      stream_output(StreamDatum { ..datum, withdrawn: 500 }, 500),
      output_to(recipient_pkh, 499),
    ],
    [recipient_pkh],
    False,
  )
}

test fail_claim_leaves_value_unaccounted() fail {
  let datum = base_datum()
  run(
    Claim,
    1_500,
    [
      stream_output(StreamDatum { ..datum, withdrawn: 500 }, 499),
      output_to(recipient_pkh, 500),
    ],
    [recipient_pkh],
    False,
  )
}

test fail_claim_drops_the_receipt() fail {
  let datum = base_datum()
  run(
    Claim,
    1_500,
    [
      plain_stream_output(StreamDatum { ..datum, withdrawn: 500 }, 500),
      output_to(recipient_pkh, 500),
    ],
    [recipient_pkh],
    False,
  )
}

test fail_claim_without_input_receipt() fail {
  let datum = base_datum()
  let tx = Transaction {
    ..placeholder,
    inputs: [
      Input {
        output_reference: mock_output_reference(0),
        output: plain_stream_output(datum, 1_000),
      },
    ],
    outputs: [
      stream_output(StreamDatum { ..datum, withdrawn: 500 }, 500),
      output_to(recipient_pkh, 500),
    ],
    extra_signatories: [recipient_pkh],
    validity_range: after(1_500),
  }
    |> with_settings(False)
  stream.spend(
    nft_policy,
    fee_bps,
    treasury_pkh,
    Some(datum),
    Claim,
    mock_output_reference(0),
    tx,
  )
}

test cancel_pays_the_worker_and_refunds_the_rest() {
  run(
    Cancel,
    1_500,
    [output_to(recipient_pkh, 500), output_to(sender_pkh, 500)],
    [sender_pkh],
    False,
  )
}

test cancel_works_while_paused() {
  run(
    Cancel,
    1_500,
    [output_to(recipient_pkh, 500), output_to(sender_pkh, 500)],
    [sender_pkh],
    True,
  )
}

test fail_cancel_by_recipient() fail {
  run(
    Cancel,
    1_500,
    [output_to(recipient_pkh, 500), output_to(sender_pkh, 500)],
    [recipient_pkh],
    False,
  )
}

test fail_cancel_keeps_the_stream_open() fail {
  let datum = base_datum()
  run(
    Cancel,
    1_500,
    [
      stream_output(StreamDatum { ..datum, withdrawn: 500 }, 500),
      output_to(recipient_pkh, 500),
    ],
    [sender_pkh],
    False,
  )
}

test fail_cancel_without_burn() fail {
  let datum = base_datum()
  let tx = Transaction {
    ..placeholder,
    inputs: [
      Input {
        output_reference: mock_output_reference(0),
        output: stream_output(datum, 1_000),
      },
    ],
    outputs: [output_to(recipient_pkh, 500), output_to(sender_pkh, 500)],
    extra_signatories: [sender_pkh],
    validity_range: between(1_000, 1_500),
  }
    |> with_settings(False)
  stream.spend(
    nft_policy,
    fee_bps,
    treasury_pkh,
    Some(datum),
    Cancel,
    mock_output_reference(0),
    tx,
  )
}

test fail_cancel_leaves_the_receipt() fail {
  let datum = base_datum()
  let tx = Transaction {
    ..placeholder,
    inputs: [
      Input {
        output_reference: mock_output_reference(0),
        output: stream_output(datum, 1_000),
      },
    ],
    outputs: [
      output_to(recipient_pkh, 500),
      Output {
        address: from_verification_key(sender_pkh),
        value: from_lovelace(500) |> add(nft_policy, receipt(datum), 1),
        datum: NoDatum,
        reference_script: None,
      },
    ],
    mint: from_asset(nft_policy, receipt(datum), -1),
    extra_signatories: [sender_pkh],
    validity_range: between(1_000, 1_500),
  }
    |> with_settings(False)
  stream.spend(
    nft_policy,
    fee_bps,
    treasury_pkh,
    Some(datum),
    Cancel,
    mock_output_reference(0),
    tx,
  )
}

test fail_cancel_underpays_the_worker() fail {
  run(
    Cancel,
    1_500,
    [output_to(recipient_pkh, 499), output_to(sender_pkh, 501)],
    [sender_pkh],
    False,
  )
}

// ------------------------- Cancel: bound forjado -----------------------------
//
// Antes del fix, `Cancel` liquidaba con el lower bound. Una empresa podía
// firmar con lower = start (devengado 0) y upper = ahora, pagar 0 y recuperar
// todo. Estos tests fijan el comportamiento nuevo: se liquida con el upper y
// la ventana debe ser finita y acotada.

test fail_cancel_with_forged_lower_bound_underpays() fail {
  // lower = start (0 devengado), upper = 1_500 (el "ahora" real). Pagar 0
  // debe fallar porque el validador liquida contra el upper (500 devengados).
  run_with_range(
    Cancel,
    between(1_000, 1_500),
    [output_to(sender_pkh, 1_000)],
    [sender_pkh],
    False,
  )
}

test cancel_with_forged_lower_bound_pays_the_upper_bound() {
  // El lower forjado no reduce el pago: se devenga al upper (500).
  run_with_range(
    Cancel,
    between(1_000, 1_500),
    [output_to(recipient_pkh, 500), output_to(sender_pkh, 500)],
    [sender_pkh],
    False,
  )
}

test fail_cancel_with_unbounded_upper() fail {
  run_with_range(
    Cancel,
    after(1_500),
    [output_to(recipient_pkh, 500), output_to(sender_pkh, 500)],
    [sender_pkh],
    False,
  )
}

test fail_cancel_with_window_too_wide() fail {
  let too_wide = 1_000 + max_cancel_validity_window_ms + 1
  run_with_range(
    Cancel,
    between(1_000, too_wide),
    [output_to(recipient_pkh, 500), output_to(sender_pkh, 500)],
    [sender_pkh],
    False,
  )
}

test fail_cancel_with_inverted_range() fail {
  run_with_range(
    Cancel,
    between(1_500, 1_000),
    [output_to(recipient_pkh, 500), output_to(sender_pkh, 500)],
    [sender_pkh],
    False,
  )
}

test cancel_at_start_pays_nothing_and_refunds_the_sender() {
  run_with_range(
    Cancel,
    between(1_000, 1_000),
    [output_to(sender_pkh, 1_000)],
    [sender_pkh],
    False,
  )
}

test cancel_after_end_pays_the_remaining_total() {
  run_with_range(
    Cancel,
    between(2_000, 2_500),
    [output_to(recipient_pkh, 1_000)],
    [sender_pkh],
    False,
  )
}

test cancel_after_partial_claim_pays_only_the_remainder() {
  let datum = StreamDatum { ..base_datum(), withdrawn: 200 }
  run_with_datum_and_range(
    datum,
    Cancel,
    between(1_000, 1_500),
    [output_to(recipient_pkh, 300), output_to(sender_pkh, 700)],
    [sender_pkh],
    False,
  )
}
