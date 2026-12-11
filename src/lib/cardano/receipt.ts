import { mConStr0, resolveDataHash } from "@meshsdk/core";

// El NFT de recibo se identifica por el hash de los campos inmutables del
// stream. Aiken calcula lo mismo con
// `blake2b_256(serialise_data(StreamReceipt { .. }))`.
export type StreamReceiptFields = {
  sender: string;
  recipient: string;
  total: number;
  start: number;
  end: number;
};

export const streamReceipt = (fields: StreamReceiptFields): string =>
  resolveDataHash(
    mConStr0([fields.sender, fields.recipient, fields.total, fields.start, fields.end]),
  );
