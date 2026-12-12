# On-chain

## 1. Ubicación

El contrato `stream` vive en **este repo**:

```text
caudal-app/
├── on-chain/lib/stream_types.ak       # datum, receipt y helpers compartidos
├── on-chain/validators/stream.ak      # validador de stream
├── on-chain/validators/stream_nft.ak  # policy de creación (NFT de recibo)
├── on-chain/legacy/giftcard.ak        # scaffold, fuera del build
├── on-chain/lib/protocol_settings.ak  # lectura de Settings
├── on-chain/plutus.json               # blueprint compilado (no versionado)
└── blueprint/plutus.json              # blueprint que consume la app
```

El scaffold `Brigada_Hackathon_DevX` contiene el demo de **gift card**, el CLI de
Settings y el devnet. El gift card se conserva en `legacy/` solo como
referencia: Aiken compila `validators/`, así que no entra en el blueprint de
Caudal. El scaffold no contiene el validador `stream` ni el frontend. El
`prebuild` embebe `blueprint/plutus.json` en
`src/lib/cardano/blueprint.generated.ts`.

- Plutus: **V3**
- Compilador: Aiken `v1.1.24`
- Validadores: `stream.stream.spend` y `stream_nft.stream_nft.mint`

## 2. Componentes

### `stream` (spend)

Custodia el monto y valida cobros/cancelaciones/cierre final. Exige que el UTxO
tenga el NFT de recibo de la stream y que la continuación lo preserve. No lee
Settings: los cobros no dependen de la pausa. `Claim`/`ClaimFinal` usan el lower
bound de la validez; `Cancel` usa el upper bound y exige una ventana acotada
para no subpagar.

### `stream_nft` (mint)

Emite un NFT de recibo por cada apertura. El token name es el hash de los campos
inmutables del datum más el UTxO semilla consumido al crear, así que el recibo es
único. La policy exige firma del sender, monto coherente, comisión a tesorería,
seed gastado, protocolo no pausado y que el output solo lleve ADA + el NFT. Con
`Burn` permite quemar el recibo al cancelar o cerrar.

## 3. Parámetros

```aiken
validator stream(
  nft_policy: PolicyId,
  fee_bps: Int,
  treasury: VerificationKeyHash,
)

validator stream_nft(
  treasury: VerificationKeyHash,
  fee_bps: Int,
  settings_policy: PolicyId,
  settings_token_name: AssetName,
)
```

| Parámetro             | Valor actual                                               | Notas                               |
| --------------------- | ---------------------------------------------------------- | ----------------------------------- |
| `settings_policy`     | `b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce` | Policy del NFT de Settings          |
| `settings_token_name` | `settings` (hex `73657474696e6773`)                        | Asset name                          |
| `nft_policy`          | `6a3fc04e6579a224c1711696e60fa4cefe154396f3f569c5fe52aa39` | Policy del NFT de recibo            |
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
  seed_tx: ByteArray,
  seed_index: Int,
}
```

Serialización: `Constr 0 [sender, recipient, total, start, end, withdrawn,
seed_tx, seed_index]` con datum **inline**. `seed_tx`/`seed_index` identifican el
UTxO que se consume al crear la stream; son inmutables y forman parte del recibo.

## 5. NFT de recibo

```aiken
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

receipt(datum) = blake2b_256(serialise_data(StreamReceipt { ... }))
```

El asset name es ese hash (32 bytes). La app calcula el mismo valor con
`resolveDataHash(mConStr0([sender, recipient, total, start, end, seed_tx,
seed_index]))`; hay un test vector compartido entre Aiken y la app:

```text
79da5f19e483092695960facc6926fc4996d815a9ddd69469cb8ebecb69a70bd
```

La unicidad es **global**: la policy exige que el `seed_tx`/`seed_index` esté
entre los inputs de la transacción de mint. Un UTxO solo se puede gastar una vez,
así que dos streams no pueden compartir recibo.

## 6. Acciones

```aiken
pub type Action {
  Claim
  Cancel
  ClaimFinal
}

pub type MintAction {
  Mint
  Burn
}
```

- Stream: `Claim` → `Constr 0 []`; `Cancel` → `Constr 1 []`; `ClaimFinal` →
  `Constr 2 []`.
- Policy: `Mint` → `Constr 0 []`; `Burn` → `Constr 1 []`.

## 7. Devengado

```aiken
accrued(total, start, end, now) =
  if end <= start then total
  else total * (clamp(now, start, end) - start) / (end - start)
```

- Aritmética entera (lovelace).
- Antes de `start` devenga 0; después de `end`, el total.
- `Claim` y `ClaimFinal` usan el **lower bound finito** de la validez. Si el
  bound no es finito, el validador falla.
- `Cancel` usa el **upper bound finito** y exige `upper - lower <= 30 min`.
  El ledger garantiza que el tiempo real de validación está dentro del
  intervalo, así que `upper >= ahora`: una empresa no puede forjar un lower en
  el pasado para pagar menos de lo devengado. La ventana acotada limita el
  sobrepago.

## 8. Reglas de `Claim`

Sea `delta = accrued_now - withdrawn`:

1. El input tiene el NFT de recibo (`receipt_name`, cantidad >= 1).
2. El input solo contiene ADA y la policy del NFT; otros tokens lo bloquean.
3. `delta > 0`.
4. `recipient` está en `extra_signatories`.
5. Hay **exactamente una** continuación en la misma dirección del script.
6. La continuación preserva la **misma cantidad** del NFT de recibo.
7. La continuación tiene datum inline con:
   `sender`, `recipient`, `total`, `start`, `end`, `seed_tx`, `seed_index`
   iguales y `withdrawn = accrued_now`.
8. `lovelace(next) = lovelace(spent) - delta`.
9. `paid_recipient >= delta - fee`.
10. `paid_treasury >= fee`.

**La pausa no se consulta en `Claim`**: el trabajador puede retirar lo devengado
aunque el protocolo esté pausado. La pausa solo se exige al acuñar (`Mint`).

## 9. Reglas de `Cancel` y `ClaimFinal`

`Cancel` (firma la empresa):

1. El input tiene el NFT de recibo.
2. `sender` está en `extra_signatories`.
3. La validez tiene **ambos bounds finitos**, `upper >= lower` y
   `upper - lower <= 30 min`.
4. `now = upper` (no el lower). `owed = accrued(upper) - withdrawn`.
5. **No** hay continuación en la dirección del script.
6. Se queman **todos** los tokens `receipt_name` del input:
   `quantity(tx.mint, nft_policy, receipt_name) == -held`.
7. Ningún output conserva el `receipt_name`.
8. `paid_recipient >= owed - fee`.
9. `paid_treasury >= fee`.

El sobrante vuelve a la empresa como cambio. Si `owed` no llega al mínimo de
salida, la app paga `max(owed, 1,5 ADA)` y **lo muestra antes de firmar** como
un subsidio de la empresa para poder cerrar el UTxO.

**Por qué el upper:** el ledger solo exige que el tiempo real de validación
caiga dentro de `[lower, upper]`. Si el contrato usara el lower, la empresa
podría firmar con `lower = start` (devengado 0) y `upper = ahora`, pagar 0 y
recuperar todo. Con el upper, `upper >= ahora`, así que `accrued(upper)` nunca
es menor que lo devengado al tiempo real. La app usa una ventana de cancelación
de 5 minutos; el máximo on-chain es 30 minutos, lo que acota el sobrepago.

`ClaimFinal` (firma el trabajador, al terminar):

1. `now >= end`.
2. `recipient` está en `extra_signatories`.
3. **No** hay continuación en la dirección del script.
4. Se quema el NFT y ningún output lo conserva.
5. `paid_recipient >= owed - fee` y `paid_treasury >= fee`.
6. No consulta la pausa.

Así el trabajador cobra todo y cierra el contrato sin depender de la empresa.
Si el remanente no llega al mínimo de salida, su propia wallet cubre la
diferencia y la recupera en el mismo pago.

## 10. Reglas de `stream_nft`

Parámetros: `treasury`, `fee_bps`, `settings_policy`, `settings_token_name`.

`Mint`:

1. Exactamente un token de la policy, cantidad 1.
2. El output que contiene el token tiene datum inline `StreamDatum`.
3. `withdrawn == 0`, `start < end`, `total >= 10 ADA`.
4. `lovelace(output) == total`.
5. El output no lleva otras políticas: `policies(output) ⊆ {ada, policy_id}`.
6. `asset_name == receipt(datum)`.
7. El `seed_tx`/`seed_index` del datum es un input de la transacción.
8. `sender` está en `extra_signatories`.
9. El protocolo **no** está pausado (`settings.pause_protocol == False`).
10. `paid_treasury >= fee`, salvo que el fee no llegue a 1,5 ADA (se condona).
11. `fee = total * fee_bps / 10_000`.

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

La instancia de Settings se despliega con el CLI de `contracts-library`, que no
vive en este repo. La app solo necesita el resultado del deploy: los valores
`PUBLIC_SETTINGS_*` del entorno. Una vez desplegada, el panel admin puede
**proponer** y **aplicar** la pausa con la wallet autorizada.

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
| NFT policy ID         | `6a3fc04e6579a224c1711696e60fa4cefe154396f3f569c5fe52aa39`                                                     |
| Stream script hash    | `8cce57faf206962372c99db6220d8cbfae1469b095ff4835a496b83d`                                                     |
| Stream script address | `addr_test1wzxvu4l67grfvgmjexwmvgsd3jl6u9rfkz2l7jp45jtts0gmhlp48`                                              |
| Settings policy       | `b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce`                                                     |
| Settings address      | `addr_test1wzcjau8caxyx7t5f2tp8kxlz6tkgfgj96la0z60ajwmh8nsd074lg`                                              |
| Settings token        | `settings`                                                                                                     |
| Tesorería             | `addr_test1qrgyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca28f5730ntrmweutnz5ztaa36z9p0fhgvfj3wy500glw2v5swe0gqf` |
| Red                   | preprod                                                                                                        |

Estos valores se derivan del blueprint actual. Si el contrato cambió y todavía
no se redesplegó, las streams nuevas no existirán en la cadena: hay que
desplegar `stream` y `stream_nft` con estos parámetros y verificar el hash y la
dirección antes del demo.

### Direcciones anteriores

- `addr_test1wzpjkduv…` (hash `832b378c…`): versión previa al fix de `Cancel`;
  liquidaba la cancelación con el lower bound. **Es la dirección de las 2
  streams que hoy están activas en Preprod.**
- `addr_test1wz3xk76…` (hash `a26b7b40…`): versión anterior, sin seed ni
  `ClaimFinal`. Las streams de esa dirección no se muestran en la app actual.
- `addr_test1wzkp0…` (hash `ac17b162…`): fee 0,75 % aplicado por la app, sin
  NFT. Las streams de esa dirección no se muestran en la app actual.
- `addr_test1wq7gy9…` (hash `3c821678…`): fee 0,30 % por cobro, versión
  anterior.

Las streams creadas contra direcciones anteriores siguen en la cadena, pero la
app solo lee la dirección actual. Para el demo hay que recrearlas.

### Migración de las 2 streams de Preprod

El fix cambia el hash del validador `stream`, así que las streams existentes
quedan en la dirección anterior (`832b378c…` / `addr_test1wzpjkduv…`). La
policy del NFT **no cambia** (`6a3fc04e…`), porque `stream_nft` no se tocó.

La app nueva lee solo la dirección nueva y no muestra esas 2 streams. Opciones:

1. **Cobrarlas con la versión anterior de la app** (build del commit
   `e9171fb` o el bundle previo al fix). El validador viejo sigue en la cadena y
   sus reglas de `Claim`/`ClaimFinal` no cambiaron: el trabajador puede cobrar
   y cerrar, y la empresa puede cancelar con la app vieja.
2. **Cobrarlas con el CLI off-chain apuntando al blueprint anterior**: el
   validador es inmutable, pero el bundle actual ya deriva la dirección nueva.
   Para el CLI hay que usar el `plutus.json` previo (git history) y los mismos
   parámetros.
3. **Recrearlas** en la dirección nueva si solo son datos de demo. Es la opción
   más simple para la entrega, pero no recupera automáticamente los fondos
   bloqueados en las viejas.

Antes de dar por cerrada la migración, verificar con la versión anterior que
cada stream vieja se pueda cobrar o cancelar. No se debe asumir que la app
nueva las ve.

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
- **Cancelar nunca paga menos de lo devengado al tiempo real de la cadena**:
  se liquida con el upper bound y la ventana está acotada.
- Al terminar, el `recipient` puede cobrar todo y cerrar con `ClaimFinal`, sin
  depender de la empresa.
- La pausa frena aperturas; los cobros y cierres siguen funcionando.
- Crear una stream exige firmar como sender y pagar la comisión.
- El NFT no se puede reutilizar: se quema al cancelar o cerrar, y su nombre
  incluye un UTxO semilla que solo se puede gastar una vez.
- La cancelación puede pagar hasta 1,5 ADA extra si lo devengado no llega al
  mínimo de salida; la app lo muestra antes de firmar.

Lo que **no** garantiza:

- Que el `recipient` sea una dirección con stake o que la resolución de la
  dirección de pago sea la “preferida” del trabajador.
- Que `stream_nft` ate el output con el NFT a la dirección del script de
  stream: la dependencia policy ↔ script es circular (S-15). Un NFT fuera del
  script no aparece en la app ni se puede gastar como stream.
- Metadatos, nombres o historial: eso vive off-chain.
- Tokens de otras policies enviados al script: quedan atrapados (el validador
  solo admite ADA y la policy del NFT).

## 15. Tests del contrato

```bash
cd caudal-app/on-chain
aiken check
```

Cubren:

- recibo y vector compartido con la app;
- claim/cancel/claimFinal con NFT, continuación y pagos;
- cancelación con lower forjado y upper finito: se rechaza si subpaga y se
  acepta si paga lo devengado al upper;
- `Cancel` con upper no finito, ventana mayor a 30 min o rango invertido:
  se rechaza;
- cancelación con 0 devengado, con devengado parcial y con stream terminada;
- que la pausa no bloquee cobros y sí bloquee aperturas;
- policy: mint con fee/firma/datum/seed/pausa, rechazos y burn;
- quema total del recibo al cancelar/cerrar y rechazo de tokens extra al abrir.

Este repo ejecuta los mismos tests Aiken en `on-chain/` (job `on-chain` del CI) y
además testea que la app arme las transacciones que el contrato espera (ver
`testing.md`).

## 16. Actualizar el contrato

1. Cambiar el Aiken en `on-chain/`.
2. `cd on-chain && aiken check && aiken build`.
3. `cp on-chain/plutus.json blueprint/plutus.json`.
4. `npm run bundle-blueprint` y rebuild del frontend y del off-chain.
5. Actualizar fixtures/tests con el policy ID, hash y dirección nuevos.
6. Revisar la [migración de las streams existentes](#migración-de-las-2-streams-de-preprod)
   antes de recrear las del demo.
7. Si cambió la semántica de tiempo, verificar que la app y el CLI liquiden
   `Cancel` con el upper bound y una ventana ≤ 30 min.

Si cambia `PUBLIC_CREATE_FEE_BPS` o `PUBLIC_TREASURY_ADDRESS`, cambia la policy
ID y la dirección del stream. No es un cambio “solo de app”.
