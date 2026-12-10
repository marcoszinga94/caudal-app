# On-chain

## 1. Ubicación

El contrato vive en el proyecto principal, no en este repo:

```text
Brigada_Hackathon_DevX/
├── on-chain/validators/stream.ak      # validador stream
├── on-chain/lib/protocol_settings.ak  # lectura de Settings
├── on-chain/plutus.json               # blueprint compilado
└── off-chain/src/settings.ts          # deploy/propose/apply de Settings
```

Este repo incluye una copia del blueprint en `blueprint/plutus.json`; el
`prebuild` la embebe en `src/lib/cardano/blueprint.generated.ts`.

- Plutus: **V3**
- Compilador: Aiken `v1.1.24`
- Validador: `stream.stream.spend`

## 2. Parámetros del validador

```aiken
validator stream(
  settings_policy: PolicyId,
  settings_token_name: AssetName,
  fee_bps: Int,
  treasury: VerificationKeyHash,
)
```

| Parámetro | Valor actual | Notas |
|---|---|---|
| `settings_policy` | `b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce` | Policy del NFT de Settings |
| `settings_token_name` | `settings` (hex `73657474696e6773`) | Asset name |
| `fee_bps` | `0` | Esta versión no cobra fee por cobro |
| `treasury` | `d0466cb64dacf43299812aac1ca06c01790d9c6799f3675791138ea8` | Payment key hash de tesorería |

Cambiar **cualquier** parámetro cambia el hash y la dirección del script. No hay
una transacción de “deploy” del script: la dirección se deriva del blueprint +
parámetros.

## 3. Datum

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
datum **inline**.

## 4. Acciones

```aiken
pub type Action {
  Claim
  Cancel
}
```

- `Claim` → `Constr 0 []`
- `Cancel` → `Constr 1 []`

## 5. Devengado

```aiken
accrued(total, start, end, now) =
  if end <= start then total
  else total * (clamp(now, start, end) - start) / (end - start)
```

- Aritmética entera (lovelace).
- Antes de `start` devenga 0; después de `end`, el total.
- `now` es el **lower bound finito** de la validez de la transacción. Si el
  bound no es finito, el validador falla.

## 6. Reglas de `Claim`

Sea `delta = accrued_now - withdrawn`:

1. `delta > 0`.
2. `recipient` está en `extra_signatories`.
3. `!settings.pause_protocol`.
4. Hay **exactamente una** continuación en la misma dirección del script.
5. La continuación tiene datum inline con:
   `sender`, `recipient`, `total`, `start`, `end` iguales y
   `withdrawn = accrued_now`.
6. `lovelace(next) = lovelace(spent) - delta`.
7. `paid_recipient >= delta - fee`.
8. `paid_treasury >= fee`.

Donde `fee = delta * fee_bps / 10_000`. Con `fee_bps = 0`, `fee = 0`.

Los pagos se suman **por payment credential**, así el cambio de la wallet (misma
credencial) no rompe la regla.

## 7. Reglas de `Cancel`

Sea `owed = accrued_now - withdrawn`:

1. `sender` está en `extra_signatories`.
2. **No** hay continuación en la dirección del script.
3. `paid_recipient >= owed - fee`.
4. `paid_treasury >= fee`.

El sobrante vuelve a la empresa como cambio de la transacción. Cancelar no está
bloqueado por la pausa.

## 8. Settings y pausa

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

El cambio es un **propose + apply** firmado por la key admin, con un delay
mínimo configurable. El CLI imprime los valores para el frontend:

```text
PUBLIC_SETTINGS_POLICY_ID=...
PUBLIC_SETTINGS_ADDRESS=...
PUBLIC_SETTINGS_TOKEN_NAME=73657474696e6773
```

El token name sale en **hex**. En el frontend hay que usar el nombre legible
`settings`: `paramsFromEnv()` lo pasa a hex. Si se pega el hex, se codifica dos
veces y la dirección del script cambia.

## 9. Direcciones actuales

| Elemento | Valor |
|---|---|
| Stream script hash | `ac17b1622c2cf61f5481a0821ca4eb0a4ea365d5542bc2b0e4965eae` |
| Stream script address | `addr_test1wzkp0vtz9sk0v865sxsgy89yav9yagm9642zhs4sujt9atspv4qew` |
| Settings policy | `b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce` |
| Settings address | `addr_test1wzcjau8caxyx7t5f2tp8kxlz6tkgfgj96la0z60ajwmh8nsd074lg` |
| Settings token | `settings` |
| Tesorería | `addr_test1qrgyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca28f5730ntrmweutnz5ztaa36z9p0fhgvfj3wy500glw2v5swe0gqf` |
| Red | preprod |

### Dirección anterior

El despliegue con `fee_bps = 30` (0,30 % por cobro) usaba:

- hash `3c8216781d0e658413e476b2ab8f2392e79707b64a992dc0096556dc`
- address `addr_test1wq7gy9ncr58xtpqnu3mt92u0ywfw09c8ke9fjtwqp9j4dhqdn6ays`

Las streams creadas contra esa dirección **no aparecen** en la app actual. Siguen
en la cadena y podrían reclamarse con una versión anterior del frontend; para el
demo hay que recrearlas.

## 10. Comisión de creación

El validador **no** conoce la comisión de creación. La transacción de apertura la
arma la app:

- output al script por `total`;
- output a `PUBLIC_TREASURY_ADDRESS` por `total * 75 / 10_000`, si el resultado
  llega a 1,5 ADA;
- el resto es cambio de la empresa.

Como crear es permissionless, una empresa podría construir la transacción sin el
output a tesorería. El contrato no lo impide. Ver `roadmap.md`.

## 11. Invariantes

Lo que el contrato garantiza:

- Nadie retira más de lo devengado.
- No se cobra dos veces: `withdrawn` solo sube.
- La continuación queda en la misma dirección y con el monto exacto.
- Solo el `recipient` cobra y solo el `sender` cancela.
- Con el protocolo pausado no pasan cobros nuevos.
- El stream solo custodia ADA; un token enviado por error quedaría atrapado.

Lo que **no** garantiza:

- Que la empresa haya pagado la comisión de creación.
- Que el `recipient` sea una dirección con stake o que la resolución de la
  dirección de pago sea la “preferida” del trabajador.
- Metadatos, nombres o historial: eso vive off-chain.

## 12. Tests del contrato

Los tests del validador viven en el proyecto principal:

```bash
cd Brigada_Hackathon_DevX/on-chain
aiken check
```

Cubren devengado, claim, cancel, pausa y las invariantes de continuación. Este
repo **no duplica** esos tests: testea que la app arme las transacciones que el
contrato espera (ver `testing.md`).

## 13. Actualizar el contrato

1. Cambiar el Aiken en `on-chain/`.
2. `just -f on-chain/Justfile build` (compila y copia `plutus.json`).
3. `aiken check`.
4. Copiar `blueprint/plutus.json` a `caudal-app/blueprint/plutus.json`.
5. Rebuild del frontend (`npm run build`); la dirección se deriva sola.
6. Actualizar los tests/fixtures con el hash/dirección nuevos.
7. Recrear las streams del demo contra la dirección nueva.

Si cambia la instancia de Settings, actualizar `PUBLIC_SETTINGS_POLICY_ID`,
`PUBLIC_SETTINGS_ADDRESS` y `PUBLIC_SETTINGS_TOKEN_NAME`, y volver a desplegar.
