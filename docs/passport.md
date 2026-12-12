# Pasaporte de ingresos

> Atestación firmada por la wallet del trabajador sobre su historial de nómina
> on-chain. Un tercero verifica la firma y **recalcula las métricas desde
> Cardano**. No hay backend, no se mueven fondos y no se cambia el contrato.

## 1. Problema

Caudal permite cobrar por segundo, pero un trabajador que necesita probar
ingresos —alquiler, crédito, visa, factoring— sigue dependiendo de un extracto
bancario o de un papel firmado por la empresa. En LATAM eso deja afuera a
freelancers, trabajadores gig y cualquier persona sin historial formal.

La nómina on-chain ya contiene la evidencia: streams, montos, fechas y recibos
NFT. El pasaporte la convierte en un artefacto portable y verificable.

## 2. Qué es y qué no es

**Es** una constancia firmada con `signData` (CIP-30 / CIP-8) sobre un JSON
canónico. Incluye métricas agregadas, la red, el script, la policy del recibo y
la foto temporal (`snapshotAt`). El verificador público vuelve a leer la cadena
y compara los números firmados con los recomputados.

**No es** una transacción, una custodia, un NFT nuevo ni una auditoría. La firma
no puede mover fondos; el pasaporte no crea estado on-chain. Es una atestación
de datos públicos.

## 3. Flujo

```text
Trabajador                        Verificador
──────────                        ───────────
wallet.signData(canonical)  ──▶   parsePassportEnvelope
                                  verifyPassportEnvelope
                                    · vínculo red/script/policy/pkh
                                    · firma CIP-30
                                  fetchPayrollHistory(snapshotAt)
                                  comparePassportToStreams
                                  ✅ / ⚠️ / ❌
```

1. La app lee streams activas y actividad del script.
2. Reconstruye las streams del trabajador y calcula las métricas en una foto
   temporal.
3. La wallet firma el JSON canónico.
4. El trabajador comparte el envelope (copiar, descargar o CLI).
5. El verificador público comprueba firma + vínculo y recalcula la cadena.

## 4. Payload

```json
{
  "payload": {
    "type": "caudal.payroll.passport",
    "version": 1,
    "network": "preprod",
    "worker": { "pkh": "…", "address": "addr_test1…" },
    "protocol": {
      "scriptAddress": "addr_test1wzxvu4l6…",
      "receiptPolicy": "6a3fc04e…"
    },
    "snapshotAt": "2026-12-11T12:00:00.000Z",
    "metrics": {
      "earnedLovelace": 300000000,
      "settledLovelace": 100000000,
      "claimableLovelace": 200000000,
      "contractedLovelace": 600000000,
      "streams": 2,
      "activeStreams": 1,
      "closedStreams": 1,
      "employers": 2,
      "firstPayroll": "2026-11-11T12:00:00.000Z",
      "lastPayroll": "2026-12-11T12:00:00.000Z",
      "daysCovered": 30,
      "averageMonthlyLovelace": 300000000
    },
    "streams": [
      {
        "receipt": "…",
        "seedTx": "…",
        "seedIndex": 0,
        "sender": "…",
        "total": 600000000,
        "start": "2026-11-11T12:00:00.000Z",
        "end": "2026-12-11T12:00:00.000Z",
        "status": "active",
        "closedAt": null,
        "earnedLovelace": 300000000,
        "withdrawnLovelace": 100000000
      }
    ],
    "senders": ["…"],
    "sources": ["txHash…"]
  },
  "signature": { "signature": "…", "key": "…" }
}
```

`streams` y `senders` son opcionales. El **modo privado** los omite y deja solo
los agregados; el verificador puede recomputar los totales igual.

### Campos

| Campo                                      | Rol                                                                |
| ------------------------------------------ | ------------------------------------------------------------------ |
| `type` / `version`                         | Identifican el formato. Hoy `caudal.payroll.passport` v1.          |
| `network`                                  | `preprod` o `mainnet`. Se compara con la config.                   |
| `worker.pkh` / `worker.address`            | Identidad de la wallet que firma.                                  |
| `protocol.scriptAddress` / `receiptPolicy` | Deployment contra el que se ata el pasaporte.                      |
| `snapshotAt`                               | Instante de la lectura; el verificador recalcula ahí.              |
| `metrics`                                  | Agregados firmados (ver §6).                                       |
| `streams`                                  | Detalle por stream (opcional). El recibo es el asset name del NFT. |
| `senders`                                  | Empresas únicas (opcional).                                        |
| `sources`                                  | Hashes de transacciones usadas como ancla (máx. 50).               |

## 5. Canonicalización

Se firma `JSON.stringify` de un objeto con **claves ordenadas recursivamente**,
sin espacios y con números finitos. Arrays conservan su orden. `undefined` se
omite.

- `src/lib/passport/canonical.ts` (app)
- `off-chain/src/passport.ts` (CLI)

El mismo algoritmo en ambos lados es intencional: el paquete off-chain se
compila por separado y no importa código del frontend.

## 6. Métricas

Para cada stream del trabajador:

- Activa: `earned = accrued(total, start, end, snapshotAt)`, `withdrawn` según el
  datum, `claimable = earned - withdrawn`.
- Cerrada: `earned = accrued(total, start, end, closedAt)`. Al cerrar
  (`Cancel` o `ClaimFinal`) todo lo devengado queda liquidado.

Agregados:

| Métrica                           | Fórmula                                                     |
| --------------------------------- | ----------------------------------------------------------- |
| `earnedLovelace`                  | Suma de `earned` de todas las streams.                      |
| `settledLovelace`                 | `withdrawn` de activas + `earned` de cerradas.              |
| `claimableLovelace`               | `earned - settled` (mínimo 0).                              |
| `contractedLovelace`              | Suma de `total`.                                            |
| `streams`                         | Streams únicas.                                             |
| `activeStreams` / `closedStreams` | Conteos por estado.                                         |
| `employers`                       | `senders` únicos.                                           |
| `firstPayroll` / `lastPayroll`    | Extremos del período.                                       |
| `daysCovered`                     | Días entre extremos (mínimo 1).                             |
| `averageMonthlyLovelace`          | `earned * 30 / daysCovered`. Es una tasa, no un anualizado. |

`Cancel` se valora al tiempo de bloque, no al upper bound que usa el contrato.
El pasaporte puede **subestimar** unos minutos de devengado; es el criterio
conservador y el verificador recalcula con la misma regla.

## 7. Verificación

### 7.1 Vínculo

- `payload.network == config.network`
- `payload.protocol.scriptAddress == streamScript().address`
- `payload.protocol.receiptPolicy == streamScript().nftPolicyId`
- `deserializeAddress(payload.worker.address).pubKeyHash == payload.worker.pkh`

### 7.2 Firma

`checkSignature(canonical(payload), signature, worker.address)` de Mesh. La
firma es COSE/CIP-8 sobre los bytes UTF-8 del JSON canónico. Cambiar cualquier
número, fecha, hash o el modo privado invalida la firma.

### 7.3 Recomputación

El verificador relee la cadena con `fetchPayrollHistory(script, policy, pkh,
snapshotAt)` y compara las métricas firmadas con `payrollMetrics(...)`. Si la
cadena avanzó después de la foto, algunas métricas líquidas pueden diferir; la
UI las muestra como advertencia, no como fraude.

Resultado visible:

| Capa                   | Valores                                            |
| ---------------------- | -------------------------------------------------- |
| Firma CIP-30           | válida / inválida                                  |
| Vínculo con Caudal     | válido / inválido                                  |
| Recomputación on-chain | coincide / difiere / no disponible / no comprobado |

## 8. Privacidad

Los montos, fechas y direcciones son públicos en Cardano. El pasaporte no
revela nada que la cadena no muestre; el modo privado solo quita el detalle por
stream y la lista de empleadores del JSON. `sources` y `snapshotAt` quedan para
que un verificador pueda auditar la foto.

El trabajador decide si firma y con quién comparte. No hay backend ni almacenamiento
del pasaporte.

## 9. Modelo de amenaza

| Amenaza                                    | Mitigación                                                                         |
| ------------------------------------------ | ---------------------------------------------------------------------------------- |
| Editar un monto después de firmar          | La firma cubre el payload canónico completo.                                       |
| Firmar métricas infladas                   | El verificador las recalcula desde el script y las marca como `mismatch`.          |
| Reutilizar un pasaporte en otro deployment | El payload ata red, script y policy.                                               |
| Suplantar al trabajador                    | La firma se verifica contra `worker.address` y su `pkh`.                           |
| Replay en otro contexto                    | No autoriza fondos; es una atestación. `snapshotAt` permite rechazar fotos viejas. |
| Historial incompleto                       | Se documenta el límite de 100 tx y se muestran las fuentes. Próximo paso: indexer. |
| Dependencia del provider                   | Si Koios falla, la UI muestra “no disponible” y no invalida la firma.              |

## 10. Límites conocidos

- La actividad se lee de las **últimas 100 transacciones** del script
  (`ACTIVITY_MAX`). Un protocolo muy activo necesita un indexer o una consulta
  por trabajador.
- Los NFT de recibo de streams cerradas están quemados: el ancla es la
  transacción de cierre (`sources`), no el UTxO actual.
- `Cancel` se valora al tiempo de bloque (ver §6).
- La firma prueba la declaración, no la identidad legal ni la veracidad de los
  datos fuera de la cadena.
- No hay verificación on-chain todavía. El formato está pensado para que un
  validador Plutus V3 pueda consumirlo con `verify_ed25519_signature`.

## 11. Consumo on-chain (próximo paso)

Un contrato de crédito o factoring puede:

1. recibir el payload y la firma como datum/redeemer;
2. canonicalizar el payload (o recibir su hash);
3. verificar la firma Ed25519 con el builtin de Plutus V3;
4. comparar `worker.pkh` con el beneficiario y usar `earned`/`contracted` como
   colateral o límite.

Eso convierte el pasaporte en una primitiva componible para DeFi, no solo en un
documento para humanos.

## 12. CLI

```bash
just passport-verify passport.json
just passport-verify passport.json --network preprod \
  --script addr_test1wzxvu4l6… \
  --policy 6a3fc04e…
```

Verifica firma y, si se pasan flags, el vínculo. Sale con código 1 si algo
falla. No necesita wallet, mnemonic ni red.

## 13. Tests

- `src/lib/passport/canonical.test.ts`: orden, determinismo, `undefined`, NaN.
- `src/lib/passport/metrics.test.ts`: activas/cerradas, cobrado/disponible,
  modo privado.
- `src/lib/passport/verify.test.ts`: firma real con `MeshWallet`, alteración,
  vínculo, parseo.
- `src/lib/cardano/payroll.test.ts`: reconstrucción del historial, duplicados,
  foto temporal, límite de actividad.
- `off-chain/src/passport.test.ts`: mismo contrato de verificación en el CLI.
- `e2e/passport.spec.ts`: verificador público, JSON inválido, firma válida y
  alteración.
