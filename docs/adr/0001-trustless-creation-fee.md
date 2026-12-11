# ADR 0001 — Comisión de creación trustless

- **Estado:** aceptado e implementado (opción A)
- **Contexto:** S-03 del [`roadmap`](../roadmap.md) y de la
  [`auditoría`](../security-audit.md)
- **Decisión:** opción A (NFT de recibo)

## 1. Problema

Hoy la comisión de 0,75 % la agrega la app al armar la transacción de apertura.
Crear es permissionless: una empresa puede construir la tx sin el output a
tesorería, y cualquiera puede crear un UTxO en el script con un datum que nombre
a otra empresa. El contrato valida `Claim` y `Cancel`, pero no la creación.

Objetivos:

1. Que una apertura sin comisión falle on-chain.
2. Que el `sender` del datum haya firmado la apertura.
3. Que el monto del datum coincida con el valor bloqueado.
4. No romper las reglas actuales de cobro/cancelación ni la pausa.
5. Poder migrar el demo sin un backend nuevo.

## 2. Opciones

### A. NFT de recibo con token name atado al datum (recomendada)

Una **minting policy** nueva emite un token por stream. El token name es el hash
de los campos inmutables del stream:

```text
receipt = blake2b_256(serialise_data(Constr 0 [sender, recipient, total, start, end]))
```

La policy `stream_nft`:

- se ejecuta en `mint` y recibe su propio `policy_id` (Aiken lo expone);
- exige exactamente un token de su policy;
- encuentra el output que contiene ese token;
- decodifica el datum inline y exige:
  - `withdrawn == 0`;
  - `total == lovelace(output)`;
  - `start < end`;
  - `sender` está en `extra_signatories`;
  - `asset_name == receipt` calculado con los campos del datum;
- exige un output a `treasury` por `fee = total * fee_bps / 10_000`, salvo que
  el fee no llegue a 1,5 ADA (se condona, igual que la app);
- tiene un redeemer `Mint` / `Burn`; `Burn` permite quemar el token (el
  validador de stream controla cuándo).

El validador de stream agrega un parámetro `nft_policy` y:

- en `Claim`, exige que el input tenga el token `receipt` y que la continuación
  lo preserve;
- en `Cancel`, exige que se quemen **todos** los tokens de esa policy con ese
  nombre y que no quede ninguno en outputs;
- el datum **no cambia**: no hace falta agregar un campo de recibo.

Ventajas:

- No hay dependencia circular: la policy no necesita la dirección del stream.
- No hay que cambiar Settings.
- La comisión y la firma del sender quedan trustless.
- Un token movido a otro datum no sirve: el name no coincide con el hash.
- Al cancelar se quema; el token no se puede reutilizar para otra stream.

Costos:

- Validador nuevo + cambios en `stream.ak` + lib compartida.
- La app debe acuñar el token, incluirlo en el output del stream, preservarlo
  en el cobro y quemarlo en la cancelación.
- Cambia el script hash y la dirección; las streams viejas no migran.
- Hay que manejar tokens extra (griefing): el `Mint` rechaza outputs con
  políticas ajenas, el cobro solo admite ADA + el NFT y la cancelación quema el
  NFT.

### B. Fee porcentual por cobro (`fee_bps = 75`)

Volver a poner `fee_bps = 75` en el validador actual y pagar la comisión en cada
`Claim`/`Cancel`. El contrato **ya** lo soporta y lo hace trustless.

Ventajas:

- Cambio mínimo: parámetro del script + restaurar el output de fee en la app.
- No hay validador nuevo ni NFT.
- La comisión se cobra sobre lo efectivamente retirado.

Costos:

- La comisión se paga al cobrar, no al abrir; el admin no cobra por adelantado.
- El fee de cada cobro puede quedar debajo del min-UTxO (~1,5 ADA): se condona o
  se acumula. Para un stream de 600 ADA cobrado en cuotas chicas, el admin
  puede cobrar poco o nada hasta el final.
- No resuelve por sí solo el spoofing de `sender` en el dashboard (sí el
  bypass de comisión, porque el cobro exige pagar el fee).

### C. Fee fijo al crear

Una policy que exige un monto fijo (por ejemplo 4,5 ADA) en tesorería al crear.

Ventajas: simple, trustless.
Costos: contradice la decisión de 0,75 %; no escala con el monto.

### D. Factory / validador de creación sin token

Un UTxO “fábrica” que se gasta y recrea en cada apertura. **Descartada:** sin un
token que el validador de stream exija, cualquiera puede crear un UTxO
directamente en el script y saltear la fábrica. No cierra el bypass.

### E. Settings con hashes de policy/script

Guardar el policy ID y el script hash en Settings y leerlos desde ambos
validadores. Funciona, pero obliga a cambiar el schema de Settings, redeployar
la instancia y migrar la app. La opción A evita ese costo.

## 3. Recomendación

**A** si se mantiene la comisión al crear. **B** si se prioriza el menor cambio
y se acepta cobrar por retiro.

A es la única que cumple los cinco objetivos sin cambiar Settings. La
complejidad está concentrada en dos validadores y en el manejo de assets de la
app; no requiere backend ni una nueva instancia de Settings.

## 4. Diseño técnico de A

### 4.1 Archivos del proyecto principal

```text
on-chain/
├── lib/stream_types.ak       # StreamDatum, Action, accrued, receipt, helpers
├── validators/stream.ak      # agrega nft_policy y checks de token
└── validators/stream_nft.ak  # minting policy
```

- `stream_types.ak` evita que el validador y la policy se importen entre sí.
- `stream_nft.ak` usa `policy_id`, `assets.quantity_of`, `outputs`, `mint`,
  `extra_signatories` y `blake2b_256(builtin.serialise_data(...))`.

### 4.2 Parámetros

```aiken
validator stream(
  settings_policy: PolicyId,
  settings_token_name: AssetName,
  nft_policy: PolicyId,
  fee_bps: Int,          // 0 en esta versión
  treasury: VerificationKeyHash,
)

validator stream_nft(
  treasury: VerificationKeyHash,
  fee_bps: Int,          // 75
)
```

La policy no recibe la dirección del stream: no hay ciclo.

### 4.3 Token name

La app calcula el mismo hash con Mesh:

```ts
const receipt = resolveDataHash(mConStr0([sender, recipient, total, start, end]));
```

Ese hex es el asset name (32 bytes) del output del stream y del `mint`.

### 4.4 Creación

Partes de la tx:

1. `mint.plutus` de `stream_nft` con redeemer `Mint` y `{ [receipt]: 1n }`.
2. Output al script con `total` lovelace + `1` token `policyId.receipt`.
3. Output a tesorería por el fee, si corresponde.
4. Firma de la empresa (payer).

La policy valida el output con el token; si el output no tiene el datum
esperado, el monto no coincide o falta la firma, falla.

### 4.5 Cobro

El output de continuación lleva ADA + el NFT de recibo, nada más. El validador
exige que el input y la continuación tengan la misma cantidad de
`nft_policy.receipt`; no permite cambiarla.

### 4.6 Cancelación

La tx quema todos los tokens `nft_policy.receipt` del UTxO del stream:

- `mint.plutus` con `{ [receipt]: -cantidad }` y redeemer `Burn`;
- el validador exige que no quede ningún token de esa policy/name en outputs.

Así el token no se puede reutilizar para abrir otra stream sin pagar de nuevo.

### 4.7 Griefing con tokens extra

El `Mint` exige que el output de la stream solo contenga ADA y el NFT de recibo
(`policies(output) ⊆ {ada, nft_policy}`). Así una apertura con un token ajeno
falla en vez de crear un UTxO que el validador de stream no podría gastar.

Reglas:

- `Mint`: rechaza políticas ajenas; la stream nace con ADA + 1 NFT.
- `Claim`: el input debe tener solo ADA + el NFT, y la continuación preserva la
  cantidad exacta en un único output.
- `Cancel` / `ClaimFinal`: se quema el NFT y ningún output conserva ese
  receipt.
- Tokens enviados directamente a la dirección del script sin pasar por el
  `Mint` no tienen el NFT y quedan inmovilizados, pero no afectan a ninguna
  stream existente ni a fondos del protocolo.

### 4.8 App

- `StreamParams` agrega `nftPolicyId` y `nftTokenName` (calculado).
- `scripts.ts` deriva la policy y su ID antes del stream script.
- `createStreamParts`: agrega `mint`, el token al output y el fee.
- `claimStreamParts`: copia los assets del input a la continuación.
- `cancelStreamParts`: agrega `mint` negativo y el script de la policy.
- `ChainStream`/`ViewStream` no cambian; el token vive en `utxo.output.amount`.
- Tests: partes de create/claim/cancel con mint/burn, build smoke con assets,
  fixtures con el nuevo hash/dirección.

### 4.9 Migración

1. Compilar/testear `on-chain` (`aiken check`).
2. Copiar el blueprint.
3. Derivar policy ID + nuevo stream hash/dirección.
4. Actualizar `PUBLIC_*` y redeployar.
5. Recrear las streams del demo; las viejas quedan en la dirección anterior.
6. Actualizar docs, fixtures y roadmap.

## 5. Plan de tests

### On-chain

- Mint con fee y firma correctos.
- Rechazo sin fee, sin firma, con `total != value`, `withdrawn != 0`,
  `start >= end`.
- Rechazo si el token name no coincide con el receipt.
- Rechazo de outputs con políticas ajenas en el `Mint`.
- Claim preserva el token; cancel lo quema y no deja recibos en outputs.
- Burn sin stream / burn de otra policy falla.

### App

- `createStreamParts` incluye mint, token y fee.
- `claimStreamParts` preserva el asset.
- `cancelStreamParts` quema la cantidad correcta.
- Build smoke con `TxBuilder` y provider fake.
- E2E: crear/cobrar/cancelar con Koios mockeado (sin red).

### Devnet

- Integración opcional con Yaci DevKit para una apertura, un cobro y una
  cancelación reales.

## 6. Riesgos

| Riesgo                                      | Mitigación                                                |
| ------------------------------------------- | --------------------------------------------------------- |
| Token name/hash distinto entre Aiken y Mesh | Test vector compartido; comparar en tests.                |
| Outputs con tokens extra                    | `Mint` exige ADA + NFT; `Claim` rechaza políticas ajenas. |
| Policy ID/distancia circular                | La policy no recibe la dirección del stream.              |
| Cambio de fee/tesorería                     | Cambia policy ID y stream hash; migración documentada.    |
| Costo de min-UTxO del output con NFT        | Mantener el mínimo de 10 ADA; test de build.              |
| Migración de streams viejas                 | Recrear demo; documentar la dirección anterior.           |

## 7. Decisión

- **Aprobado A:** implementar policy + cambios en stream + app.
- **Aprobado B:** cambiar `fee_bps` a 75 y restaurar el fee por cobro; sin NFT.
- **Aplazado:** dejar S-03 como está y priorizar otros fixes.

Sin aprobación no se modifica `Brigada_Hackathon_DevX/on-chain` ni se cambia la
dirección del script.
