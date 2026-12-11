# Changelog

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
