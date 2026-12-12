# Verificación reproducible

Resultado de la última corrida local sobre `main` (diciembre de 2026). No se
firmaron ni enviaron transacciones reales contra Preprod: los tests de Cardano
usan fixtures, providers fake y wallets simuladas.

## Comandos y resultados

```bash
npm ci --ignore-scripts
npm run typecheck          # 0 errores, 0 warnings
npm test                   # 30 archivos, 257 tests
npm run test:coverage      # 87,54 % statements · 75,57 % branches
                           # 92,26 % functions · 91,00 % lines
npm run build              # 14 páginas
npm run audit              # 0 high/critical · 4 low
npx playwright test        # 48 passed, 6 skipped (incluye 2 opt-in de Preprod)
cd on-chain && aiken check # 38 checks, 0 errores
cd on-chain && aiken build # blueprint reproducible
```

El workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) corre
frontend y on-chain en jobs separados:

- **Frontend:** `typecheck`, `format:check`, `test`, `build`, `audit`,
  `test:e2e`.
- **On-chain:** `aiken check`, `aiken build` y `git diff` contra
  `blueprint/plutus.json`.

## Preprod smoke (solo lectura)

```bash
npm run smoke:preprod
```

No firma ni envía transacciones. Lee Koios y verifica:

- que `tip` responde;
- que el script y la policy derivados del blueprint son los esperados;
- que el UTxO de Settings existe y su `pause_protocol` se decodifica;
- que cada stream del script decodifica y su NFT de recibo coincide;
- que `address_txs` responde.

Resultado local del 11/12/2026:

```text
script  addr_test1wzpjkduv…  policy  6a3fc04e…
tip OK · settings OK (paused=false) · 2 streams · 2 recibos OK · activity OK
```

Este smoke no reemplaza una prueba de escritura: para crear/cobrar/cancelar
contra Preprod hace falta una wallet de prueba con tADA y firma real.

También hay un E2E opt-in contra el sitio desplegado y Preprod:

```bash
PREPROD_LIVE=1 npx playwright test e2e/preprod-live.spec.ts --project=desktop
```

Abre `caudalapp.vercel.app/app`, agrega una cuenta de prueba efímera, elige
“Para cobrar” y verifica que el panel carga leyendo Preprod. No firma ni envía
transacciones. Resultado local: **1 passed**.

## Cobertura

| Métrica    | Valor  | Umbral |
| ---------- | ------ | ------ |
| Statements | 87,54% | 60%    |
| Branches   | 75,57% | 50%    |
| Functions  | 92,26% | 60%    |
| Lines      | 91,00% | 60%    |

`blueprint.generated.ts` queda excluido por ser generado.

## Tests Aiken (38 checks)

Cubren, entre otros:

- recibo y vector compartido con la app;
- `Claim`, `Cancel` y `ClaimFinal` con NFT, continuación y pagos;
- que la pausa no bloquee cobros y sí bloquee aperturas;
- mint con fee, firma, datum, seed único y pausa;
- quema total del recibo y rechazo de outputs que lo conserven.

## Límites de esta verificación

- No hay pruebas dinámicas de escritura contra Preprod ni firma con una wallet real.
- La app desplegada se probó en **modo lectura** contra Preprod con una cuenta efímera sin fondos.
- No se probó RLS de Supabase contra un proyecto real.
- No se hizo pentest, fuzzing ni prueba de carga.
- Los E2E simulan la wallet CIP-30 e interceptan Koios; verifican UI y flujo,
  no la red.

Estos límites están alineados con [`security-audit.md`](security-audit.md): la
revisión es interna y estática, no una auditoría externa formal.
