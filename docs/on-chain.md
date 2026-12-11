# On-chain

## 1. Ubicación

El contrato vive en el proyecto principal, no en este repo:

```text
Brigada_Hackathon_DevX/
├── on-chain/lib/stream_types.ak       # datum, receipt y helpers compartidos
├── on-chain/validators/stream.ak      # validador de stream
├── on-chain/validators/stream_nft.ak  # policy de creación (NFT de recibo)
├── on-chain/lib/protocol_settings.ak  # lectura de Settings
├── on-chain/plutus.json               # blueprint compilado
└── off-chain/src/settings.ts          # deploy/propose/apply de Settings
```

Este repo incluye un **espejo** de la fuente en `on-chain/` y una copia del
blueprint en `blueprint/plutus.json`; el `prebuild` la embebe en
`src/lib/cardano/blueprint.generated.ts`. La fuente canónica sigue siendo
`Brigada_Hackathon_DevX/on-chain`.

- Plutus: **V3**
- Compilador: Aiken `v1.1.24`
- Validadores: `stream.stream.spend` y `stream_nft.stream_nft.mint`

## 2. Componentes

### `stream` (spend)

Custodia el monto y valida cobros/cancelaciones. Exige que el UTxO tenga el NFT
de recibo de la stream y que la continuación lo preserve.

### `stream_nft` (mint)

Emite un NFT de recibo por cada apertura. El token name es el hash de los campos
inmutables del datum. La policy exige firma del sender, monto coherente y
comisión a tesorería. Con `Burn` permite quemar el recibo al cancelar.

## 3. Parámetros

```aiken
validator stream(
  settings_policy: PolicyId,
  settings_token_name: AssetName,
  nft_policy: PolicyId,
  fee_bps: Int,
  treasury: VerificationKeyHash,
)

validator stream_nft(
  treasury: VerificationKeyHash,
  fee_bps: Int,
)
```

| Parámetro             | Valor actual                                               | Notas                               |
| --------------------- | ---------------------------------------------------------- | ----------------------------------- |
| `settings_policy`     | `b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce` | Policy del NFT de Settings          |
| `settings_token_name` | `settings` (hex `73657474696e6773`)                        | Asset name                          |
| `nft_policy`          | `61cb72df2e3426b64845196ad731425ef079969cd3ea08977edeab99` | Policy del NFT de recibo            |
| `stream.fee_bps`      | `0`                                                        | Esta versión no cobra fee por cobro |
| `stream_nft.fee_bps`  | `75`                                                       | 0,75 % al crear                     |
| `treasury`            | `d0466cb64dacf43299812aac1ca06c01790d9c6799f3675791138ea8` | Payment key hash de tesorería       |

Cambiar cualquier parámetro **del stream** cambia su hash y dirección. Cambiar
`treasury` o `stream_nft.fee_bps` cambia la policy ID del NFT y, en cascada, la
dirección del stream. No hay una transacción de “deploy” de los scripts: las
direcciones se derivan del blueprint + parámetros.

## 4. Datum

```aiken
pub type StreamDatum {
  sender: VerificationKeyHash,
  recipient: VerificationKeyHash,
  total: Lovelace,
  start: Int,      // POSIX ms
  end: Int,        // POSIX ms
  withdrawn: Lovelace,
}
```

Serialización: `Constr 0 [sender, recipient, total, start, end, withdrawn]` con
datum **inline**. El NFT de recibo **no** agrega campos al datum.

## 5. NFT de recibo

```aiken
pub type StreamReceipt {
  StreamReceipt {
    sender: VerificationKeyHash,
    recipient: VerificationKeyHash,
    total: Lovelace,
    start: Int,
    end: Int,
  }
}

receipt(datum) = blake2b_256(serialise_data(StreamReceipt { ... }))
```

El asset name es ese hash (32 bytes). La app calcula el mismo valor con
`resolveDataHash(mConStr0([sender, recipient, total, start, end]))`; hay un test
vector compartido entre Aiken y la app:

```text
db349b927f9f1b8840b6a6aad7f397a1f2705b55bb80d6bb9f6ecb1e943c0d15
```

## 6. Acciones

```aiken
pub type Action {
  Claim
  Cancel
}

pub type MintAction {
  Mint
  Burn
}
```

- Stream: `Claim` → `Constr 0 []`; `Cancel` → `Constr 1 []`.
- Policy: `Mint` → `Constr 0 []`; `Burn` → `Constr 1 []`.

## 7. Devengado

```aiken
accrued(total, start, end, now) =
  if end <= start then total
  else total * (clamp(now, start, end) - start) / (end - start)
```

- Aritmética entera (lovelace).
- Antes de `start` devenga 0; después de `end`, el total.
- `now` es el **lower bound finito** de la validez de la transacción. Si el
  bound no es finito, el validador falla.

## 8. Reglas de `Claim`

Sea `delta = accrued_now - withdrawn`:

1. El input tiene el NFT de recibo (`receipt_name`, cantidad >= 1).
2. El input solo contiene ADA y la policy del NFT; otros tokens lo bloquean.
3. `delta > 0`.
4. `recipient` está en `extra_signatories`.
5. `!settings.pause_protocol`.
6. Hay **exactamente una** continuación en la misma dirección del script.
7. La continuación preserva la **misma cantidad** del NFT de recibo.
8. La continuación tiene datum inline con:
   `sender`, `recipient`, `total`, `start`, `end` iguales y
   `withdrawn = accrued_now`.
9. `lovelace(next) = lovelace(spent) - delta`.
10. `paid_recipient >= delta - fee`.
11. `paid_treasury >= fee`.

Donde `fee = delta * fee_bps / 10_000`. Con `fee_bps = 0`, `fee = 0`.

Los pagos se suman **por payment credential**, así el cambio de la wallet (misma
credencial) no rompe la regla.

## 9. Reglas de `Cancel`

Sea `owed = accrued_now - withdrawn`:

1. El input tiene el NFT de recibo.
2. `sender` está en `extra_signatories`.
3. **No** hay continuación en la dirección del script.
4. Se queman **todos** los tokens `receipt_name` del input:
   `quantity(tx.mint, nft_policy, receipt_name) == -held`.
5. Ningún output conserva el `receipt_name`.
6. `paid_recipient >= owed - fee`.
7. `paid_treasury >= fee`.

El sobrante vuelve a la empresa como cambio de la transacción. Cancelar no está
bloqueado por la pausa.

## 10. Reglas de `stream_nft`

`Mint`:

1. Exactamente un token de la policy, cantidad 1.
2. El output que contiene el token tiene datum inline `StreamDatum`.
3. `withdrawn == 0`, `start < end`, `total >= 10 ADA`.
4. `lovelace(output) == total`.
5. `asset_name == receipt(datum)`.
6. `sender` está en `extra_signatories`.
7. `paid_treasury >= fee`, salvo que el fee no llegue a 1,5 ADA (se condona).
8. `fee = total * fee_bps / 10_000`.

`Burn`: permite cantidades negativas del token (el validador de stream decide
cuándo).

## 11. Settings y pausa

`protocol_settings.read` busca el UTxO de Settings como **reference input** por
policy + token y decodifica:

```aiken
SettingsDatum {
  current: ProtocolSettings { pause_protocol: Bool },
  next: Option<...>,
  next_apply: Option<...>,
}
```

- `ProtocolSettings` es `Constr 0 [Bool]`.
- `False` = `Constr 0 []`; `True` = `Constr 1 []`.
- La app lee `datum.fields[0].fields[0].constructor` (Mesh lo devuelve como
  `BigInt`; el código acepta `number` y `bigint`).

La instancia de Settings se despliega y actualiza desde el CLI de `off-chain/`:

```bash
just -f off-chain/Justfile settings-init   # pause_protocol = false
just -f off-chain/Justfile pause           # propose + apply true
just -f off-chain/Justfile unpause         # propose + apply false
```

El CLI imprime:

```text
PUBLIC_SETTINGS_POLICY_ID=...
PUBLIC_SETTINGS_ADDRESS=...
PUBLIC_SETTINGS_TOKEN_NAME=73657474696e6773
```

El token name sale en **hex**. En el frontend hay que usar el nombre legible
`settings`: `paramsFromEnv()` lo pasa a hex. Si se pega el hex, se codifica dos
veces y la dirección del script cambia.

## 12. Direcciones actuales

| Elemento              | Valor                                                                                                          |
| --------------------- | -------------------------------------------------------------------------------------------------------------- |
| NFT policy ID         | `61cb72df2e3426b64845196ad731425ef079969cd3ea08977edeab99`                                                     |
| Stream script hash    | `a26b7b40580eb0975583440b0aa5e3c27b022058345e975f67e427d2`                                                     |
| Stream script address | `addr_test1wz3xk76qtq8tp964sdzqkz49u0p8kq3qtq69a96lvljz05sprjvl3`                                              |
| Settings policy       | `b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce`                                                     |
| Settings address      | `addr_test1wzcjau8caxyx7t5f2tp8kxlz6tkgfgj96la0z60ajwmh8nsd074lg`                                              |
| Settings token        | `settings`                                                                                                     |
| Tesorería             | `addr_test1qrgyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca28f5730ntrmweutnz5ztaa36z9p0fhgvfj3wy500glw2v5swe0gqf` |
| Red                   | preprod                                                                                                        |

### Direcciones anteriores

- `addr_test1wzkp0…` (hash `ac17b162…`): fee 0,75 % aplicado por la app, sin
  NFT. Las streams de esa dirección no se muestran en la app actual.
- `addr_test1wq7gy9…` (hash `3c821678…`): fee 0,30 % por cobro, versión
  anterior.

Las streams creadas contra direcciones anteriores siguen en la cadena, pero la
app solo lee la dirección actual. Para el demo hay que recrearlas.

## 13. Comisión de creación

La comisión es **trustless**: la exige `stream_nft` al acuñar el NFT.

- `fee = total * 75 / 10_000`.
- Se paga a `treasury` en la misma transacción de apertura.
- Si `fee < 1,5 ADA`, se condona (no se crea un output inválido).
- El output del stream lleva `total` ADA + 1 NFT de recibo.
- El sender del datum debe firmar la apertura.

La app sigue armando la transacción, pero si omite el fee o el NFT, la policy
rechaza el mint y la stream no se crea.

## 14. Invariantes

Lo que el contrato garantiza:

- Nadie retira más de lo devengado.
- No se cobra dos veces: `withdrawn` solo sube.
- La continuación queda en la misma dirección, con el monto exacto y el NFT.
- Solo el `recipient` cobra y solo el `sender` cancela.
- Con el protocolo pausado no pasan cobros nuevos.
- Crear una stream exige firmar como sender y pagar la comisión.
- El NFT no se puede reutilizar: se quema al cancelar.

Lo que **no** garantiza:

- Que el `recipient` sea una dirección con stake o que la resolución de la
  dirección de pago sea la “preferida” del trabajador.
- Metadatos, nombres o historial: eso vive off-chain.
- Tokens de otras policies enviados al script: quedan atrapados (el validador
  solo admite ADA y la policy del NFT).

## 15. Tests del contrato

```bash
cd Brigada_Hackathon_DevX/on-chain
aiken check
```

Cubren:

- recibo y vector compartido con la app;
- claim/cancel con NFT, pausa, continuación y pagos;
- policy: mint con fee/firma/datum, rechazos y burn;
- quema total del recibo al cancelar y tokens extra.

Este repo **no duplica** esos tests: testea que la app arme las transacciones que
el contrato espera (ver `testing.md`).

## 16. Actualizar el contrato

1. Cambiar el Aiken en `on-chain/`.
2. `just -f on-chain/Justfile build` (compila y copia `plutus.json`).
3. `aiken check`.
4. Copiar `blueprint/plutus.json` a `caudal-app/blueprint/plutus.json`.
5. `npm run bundle-blueprint` y rebuild del frontend.
6. Actualizar fixtures/tests con el policy ID, hash y dirección nuevos.
7. Recrear las streams del demo.

Si cambia `PUBLIC_CREATE_FEE_BPS` o `PUBLIC_TREASURY_ADDRESS`, cambia la policy
ID y la dirección del stream. No es un cambio “solo de app”.
