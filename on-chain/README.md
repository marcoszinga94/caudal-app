# On-chain (espejo)

Copia de referencia de `Brigada_Hackathon_DevX/on-chain` para mantener el
contrato junto a la app. La fuente canónica es el proyecto principal; este
espejo existe para que el repo de Caudal sea autocontenido y para revisar los
validadores sin salir del frontend.

## Compilar y testear

Requisitos: [Aiken](https://aiken-lang.org) `v1.1.24`.

```bash
cd on-chain
aiken check
aiken build
```

`aiken build` genera `on-chain/plutus.json`. La app consume
`../blueprint/plutus.json`; para actualizarlo desde este espejo:

```bash
cd on-chain
just build          # aiken build + copia a ../blueprint/plutus.json
```

## Archivos

- `validators/stream.ak` — validador de streams.
- `validators/stream_nft.ak` — policy del NFT de recibo y comisión de creación.
- `legacy/giftcard.ak` — gift card del scaffold, fuera de `validators/` para que
  Aiken no lo compile en el blueprint de Caudal.
- `lib/stream_types.ak` — datum, recibo y helpers compartidos.
- `lib/protocol_settings.ak` — lectura del Settings del protocolo.
- `lib/helpers.ak` — helpers de tests.

El blueprint compilado que usa la app vive en `../blueprint/plutus.json`; no se
versiona el `plutus.json` generado dentro de `on-chain/`.
