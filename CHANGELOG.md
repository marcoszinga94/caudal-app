# Changelog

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
