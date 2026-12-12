# Changelog

## 2026-12-12 — Equipo unificado y dashboard de empresa

### Producto

- **Nómina y contactos ahora son una sola entidad: Equipo.**
- Nuevo storage `caudal:team`; migración automática desde `caudal:roster` y
  `caudal:contacts` (sin pérdida; las claves viejas se borran tras guardar).
- Panel único **Equipo**: importar CSV/TSV, pegar datos, agregar/editar/quitar
  miembros y ver el estado de sus streams.
- Dashboard de empresa con equipo, nómina mensual, streams activas, bloqueado,
  devengado, pagado, cobertura y próximo cierre.
- **Usar** un miembro precarga el formulario de creación y hace scroll; no firma
  ni crea streams.
- El CSV/TSV agrega la columna opcional `account`/`cuenta`.

### Eliminado

- `ContactsPanel`, `contacts.ts`, `PayrollRoster`, `roster.ts` y `roster-csv.ts`
  como conceptos separados.
- `docs/payroll-roster.md` se reemplaza por [`docs/team.md`](docs/team.md).

### Tests

- Migración, storage, merge, alta/edición/borrado y totales del equipo.
- CSV/TSV con cuenta, sin cabecera y autodetección.
- Panel de equipo y dashboard de empresa.
- E2E de importación, pegado y uso de un miembro sin crear streams.

## 2026-12-12 — Nómina: importación sin cabecera

- Si el CSV/TSV o el texto pegado no trae cabecera, se asume el orden
  `name,address,amount_ada,days`.
- La vista previa avisa “No se detectó cabecera” para confirmar el orden.
- Cubre el caso de pegar directamente un rango de Excel/Sheets sin títulos.

## 2026-12-12 — Nómina local desde CSV

### Producto

- La empresa puede **importar su equipo desde un CSV/TSV** en la nueva tarjeta
  **Nómina**, o **pegar datos** desde Excel/Google Sheets.
- Autodetección de delimitador (coma, punto y coma o tabulación) y soporte de
  decimales con coma (`600,50`) y separadores de miles.
- Columnas: `name`, `address`, `amount_ada` (opcional) y `days` (opcional).
  Monto y días usan 600 ADA / 30 días si faltan.
- Vista previa con filas válidas e inválidas, total por período y equivalente
  mensual.
- Modos **agregar/actualizar** por dirección o **reemplazar** la nómina.
- Exportación de la nómina y plantilla descargable.
- El formulario de creación agrega **Usar empleado de la nómina** para precargar
  dirección, monto y días.

### Alcance

- **No crea streams, no firma y no mueve fondos.** Es una nómina local en
  `localStorage`, igual que los contactos.
- Sin cambios de contrato, sin dependencias nuevas y sin backend.

### Tests y docs

- Tests del parser CSV (comillas, BOM/CRLF, alias, defaults, duplicados, límite),
  storage/merge y componente de nómina.
- E2E: una empresa local sube un CSV e importa sin crear streams.
- Nueva guía [`docs/payroll-roster.md`](docs/payroll-roster.md).

## 2026-12-11 — Pasaporte de ingresos

### Producto

- Nuevo **Pasaporte de ingresos**: el trabajador firma con su wallet una
  atestación CIP-30/CIP-8 de su historial de nómina on-chain.
- Verificador público en `/passport` (es/en): comprueba la firma, el vínculo con
  la red/script/policy y **recalcula las métricas desde Cardano**.
- Modo privado: omite el detalle por stream y la lista de empleadores del JSON.
- Landing y documentación (`docs/passport.md`, `docs/demo-passport.md`) con la
  narrativa para el jurado.

### Off-chain

- `caudal-off-chain` exporta `verifyPassportEnvelope` y
  `parsePassportEnvelope`.
- Nuevo comando `just passport-verify <file.json>`; verifica firma y, con flags,
  el vínculo. No necesita wallet, mnemonic ni red.

### Datos

- `ProtocolEvent` incluye `seedTx`, `seedIndex`, `start` y `end` para agrupar
  eventos de una misma stream y reconstruir los cierres.
- `fetchPayrollHistory` reconstruye streams activas y cerradas en una foto
  temporal (`snapshotAt`) y calcula devengado, cobrado, disponible, contratado y
  promedio mensual.

### Seguridad y compatibilidad

- **No cambia el contrato**, el hash, la dirección ni la policy de recibos.
- La firma no mueve fondos; el pasaporte no crea estado on-chain.
- Los flujos create/claim/cancel/claimFinal/pause no cambian.
- El verificador no confía en el emisor: si un número se altera, falla la firma;
  si se infla, la recomputación lo marca como `mismatch`.

## 2026-12-11 — Fix de cancelación: upper bound y ventana acotada

### Protocolo

- **S-14 (Alta, corregido):** `Cancel` usaba el lower bound de la validez. Una
  empresa podía firmar con `lower = start` y `upper = ahora`, pagar 0 al
  trabajador y recuperar todo. Ahora `Cancel` liquida con el **upper bound
  finito** y exige `upper - lower <= 30 min`.
- `Claim` y `ClaimFinal` no cambian: `Claim` sigue con el lower (la stream
  continúa y no hay pérdida) y `ClaimFinal` paga `total - withdrawn`.
- Tests Aiken nuevos: lower forjado con subpaga (falla), lower forjado con pago
  al upper (pasa), upper no finito (falla), ventana > 30 min (falla), rango
  invertido (falla), cancelación con 0 devengado, con devengado parcial y con
  stream terminada. Total: **46 checks, 0 errores**.
- El E2E del devnet arma una cancelación forjada sin pago y verifica que el
  ledger la rechace; después ejecuta la cancelación honesta.

### App y off-chain

- `cancelStreamParts` (app y `off-chain/`) calculan lo devengado al upper bound,
  no al lower. La app usa una ventana de cancelación de **5 min** y muestra el
  monto con el mismo criterio antes de firmar.
- La nota de cancelación aclara que se paga lo devengado hasta el cierre de la
  ventana de validez.

### Deployment

- Nuevo hash del validador `stream`:
  `8cce57faf206962372c99db6220d8cbfae1469b095ff4835a496b83d`; nueva
  dirección:
  `addr_test1wzxvu4l67grfvgmjexwmvgsd3jl6u9rfkz2l7jp45jtts0gmhlp48`.
- La policy del NFT de recibo **no cambia**:
  `6a3fc04e6579a224c1711696e60fa4cefe154396f3f569c5fe52aa39`
  (`stream_nft` no se tocó).
- Las **2 streams activas en Preprod** quedan en la dirección anterior
  (`832b378c…` / `addr_test1wzpjkduv…`). La app nueva no las muestra: se cobran
  con la versión previa o se recrean. Ver
  `docs/on-chain.md#migración-de-las-2-streams-de-preprod`.

### Documentación

- `docs/on-chain.md`, `docs/security-audit.md`, `spec/stream.md`, `README.md` y
  `docs/verification.md` actualizados con la semántica de tiempo, el nuevo
  hash/address, los tests y la migración.

## 2026-12-11 — Estructura cardano-init y E2E del stream

- `Justfile` raíz con `build`, `test`, `frontend`, `devnet` y
  `test-integration`; `just build` y `just test` corren desde la raíz.
- Nuevo paquete `off-chain/` (MeshJS + contracts-library): `StreamContract`,
  CLI de `settings-init`/`pause`/`create`/`claim`/`cancel`, tests offline y
  E2E contra un devnet.
- Nuevo `devnet/` con el ciclo de Yaci DevKit y el smoke del índice/blueprint.
- E2E real del stream: crear, cobrar parcial, cancelar, cobro final y
  pausa/despausa; corre con `just test` y exige el devnet con
  `just test-integration-required`.
- `spec/` con la especificación del protocolo `stream`.
- README con estructura, comandos, deployment Preprod completo y equipo.
- CI con job `off-chain`; `.env.example` con las variables del CLI/devnet.

## 2026-12-11 — Correcciones de la auditoría completa

### Protocolo

- `stream_nft` rechaza outputs con políticas ajenas: una apertura con un token
  extra ya no puede dejar los fondos atrapados. Nuevo test
  `fail_mint_with_extra_token` (38 checks Aiken).
- El cambio de código altera la policy del NFT y el hash del script. Los nuevos
  valores derivados son policy `6a3fc04e…` y script `832b378c…` /
  `addr_test1wzpjkduv…`; **hay que redesplegar** el contrato en Preprod y
  actualizar el entorno antes de crear streams nuevas.

### App y datos

- `update`/`delete` del vault filtran también por `user_id`, además de RLS.
- La dirección de pago del trabajador y los links a Cardanoscan usan la red
  configurada (`preprod`/`mainnet`) en vez de estar hardcodeados a preprod.
- El gift card del scaffold sale de `validators/` (queda en `on-chain/legacy/`)
  y ya no se compila en el blueprint.
- `/app` carga el panel pesado con `React.lazy`: el chunk de entrada baja a
  ~0,7 KB gzip y el panel se descarga en paralelo tras el primer render.
- Se eliminó `rolesFor`, código muerto en producción.

### Documentación

- La comisión 0,75 % documenta la condonación en streams de menos de 200 ADA
  (README, landing, guía, glosario y ADR).
- Se corrigieron las referencias a `localStorage` para cuentas de prueba, los
  comandos de Settings que no existen en este repo, las cifras de cobertura y
  las afirmaciones sobre mainnet y la pausa desde el CLI.

## 2026-12-11 — Post-audit hardening

### Protocolo

- La **pausa** se movió al `Mint` de `stream_nft`: frena aperturas y nunca
  bloquea `Claim`, `ClaimFinal` ni `Cancel`.
- Nuevo **`ClaimFinal`**: al terminar, el trabajador cobra todo, quema el NFT y
  cierra sin depender de la empresa.
- **NFT único**: el datum y el recibo incluyen `seed_tx`/`seed_index`; la policy
  exige que ese UTxO sea input del mint.
- La cancelación muestra el **sobrepago por mínimo de salida** antes de firmar.

### Custodia y privacidad

- Las cuentas locales viven **solo en `sessionStorage`**; se eliminó la opción de
  recordarlas en `localStorage` y la app borra copias viejas.
- Aviso visible de que montos, fechas y direcciones son públicos en Cardano.

### Entrega

- README y documentación pública separan claramente:
  - **`caudal-app`**: app, contrato `stream`, blueprint y tests (entrega oficial).
  - **`Brigada_Hackathon_DevX`**: scaffold cardano-init, ContractsLibrary y
    devnet; no contiene el validador `stream`.
- CI con job `on-chain`: `aiken check`, `aiken build` y diff del blueprint.
- Resultados reproducibles en [`docs/verification.md`](docs/verification.md).

### Interfaz

- Español en `/` e inglés en `/en`; el selector de idioma conserva la ruta.
- Etiqueta **Preprod · tADA de prueba · sin valor real** junto al saldo.
- Link a Cardanoscan y hora de última lectura en la tarjeta del stream.
- Reintento explícito en el banner de error y contraste secundario mejorado.

### Testing

- `npm run smoke:preprod`: smoke de solo lectura contra Preprod (Koios, Settings,
  script, streams y recibos NFT). No firma ni envía transacciones.
- `PREPROD_LIVE=1` E2E contra la app desplegada: verifica login con cuenta
  efímera y lectura real de Preprod.
