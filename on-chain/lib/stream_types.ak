use aiken/cbor
use aiken/collection/list
use aiken/crypto.{VerificationKeyHash, blake2b_256}
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets.{
  AssetName, Assets, Lovelace, PolicyId, lovelace_of, quantity_of,
}
use cardano/transaction.{Input, Output, OutputReference, Transaction}

/// Estado de una stream. El orden de los campos es el del datum on-chain.
pub type StreamDatum {
  sender: VerificationKeyHash,
  recipient: VerificationKeyHash,
  total: Lovelace,
  start: Int,
  end: Int,
  withdrawn: Lovelace,
  /// UTxO que se consume al crear la stream. Hace único el recibo: nadie
  /// puede volver a usar el mismo seed porque ese input ya fue gastado.
  seed_tx: ByteArray,
  seed_index: Int,
}

pub type Action {
  Claim
  Cancel
  /// Cobro final al terminar la stream: paga lo que queda y quema el NFT.
  ClaimFinal
}

/// Datos inmutables que se serializan para derivar el token name del recibo.
/// Aiken lo serializa como `Constr 0 [sender, recipient, total, start, end, seed_tx, seed_index]`,
/// el mismo `mConStr0` que usa la app para calcular el asset name.
pub type StreamReceipt {
  StreamReceipt {
    sender: VerificationKeyHash,
    recipient: VerificationKeyHash,
    total: Lovelace,
    start: Int,
    end: Int,
    seed_tx: ByteArray,
    seed_index: Int,
  }
}

/// Asset name del NFT de recibo: hash del datum inmutable + seed único.
pub fn receipt(datum: StreamDatum) -> AssetName {
  blake2b_256(
    cbor.serialise(
      StreamReceipt {
        sender: datum.sender,
        recipient: datum.recipient,
        total: datum.total,
        start: datum.start,
        end: datum.end,
        seed_tx: datum.seed_tx,
        seed_index: datum.seed_index,
      },
    ),
  )
}

/// Lo devengado a la fecha `now`, con clamp entre `start` y `end`.
pub fn accrued(total: Lovelace, start: Int, end: Int, now: Int) -> Lovelace {
  if end <= start {
    total
  } else {
    let at = if now < start {
      start
    } else if now > end {
      end
    } else {
      now
    }
    total * ( at - start ) / ( end - start )
  }
}

pub fn find_input(inputs: List<Input>, ref: OutputReference) -> Input {
  expect Some(input) = list.find(
    inputs,
    fn(input) { input.output_reference == ref },
  )
  input
}

pub fn continuations(tx: Transaction, script_address: Address) -> List<Output> {
  list.filter(tx.outputs, fn(output) { output.address == script_address })
}

pub fn sum_lovelace(outputs: List<Output>) -> Lovelace {
  list.foldl(
    outputs,
    0,
    fn(output, total) { total + lovelace_of(output.value) },
  )
}

pub fn outputs_to(tx: Transaction, pkh: VerificationKeyHash) -> List<Output> {
  list.filter(
    tx.outputs,
    fn(output) {
      when output.address.payment_credential is {
        VerificationKey(hash) -> hash == pkh
        Script(_) -> False
      }
    },
  )
}

/// Cantidad del NFT de recibo en un value.
pub fn nft_quantity(value: Assets, policy: PolicyId, name: AssetName) -> Int {
  quantity_of(value, policy, name)
}

/// Al menos un NFT de recibo.
pub fn has_nft(value: Assets, policy: PolicyId, name: AssetName) -> Bool {
  nft_quantity(value, policy, name) >= 1
}
