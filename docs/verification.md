# Verificación reproducible

Resultado de la última corrida local sobre `main` (diciembre de 2026). No se
firmaron ni enviaron transacciones reales contra Preprod: los tests de Cardano
usan fixtures, providers fake y wallets simuladas.

## Comandos y resultados

```bash
npm ci --ignore-scripts
npm run typecheck          # 0 errores, 0 warnings
npm test                   # 38 archivos, 312 tests
npm run test:coverage      # 87,15 % statements · 76,11 % branches
                           # 92,21 % functions · 90,46 % lines
npm run build              # 16 páginas
npm run audit              # 0 high/critical · 4 low
npx playwright test        # 56 passed, 6 skipped (incluye 2 opt-in de Preprod)
cd on-chain && aiken check # 46 checks, 0 errores
cd on-chain && aiken build # blueprint reproducible
just test                  # incluye devnet E2E: 13 tests off-chain, 3 archivos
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

Resultado local del 11/12/2026, después del fix de `Cancel`:

```text
script  addr_test1wzxvu4l6…  policy  6a3fc04e…
tip OK · settings OK (paused=false) · 0 streams · 0 recibos OK · activity OK
```

El smoke deriva la dirección **nueva** del blueprint actual. Da 0 streams
porque las **2 streams existentes** quedaron en la dirección anterior
(`addr_test1wzpjkduv…`, previa al fix); ver
[`on-chain.md`](on-chain.md#migración-de-las-2-streams-de-preprod). El script
nuevo todavía no está “desplegado” en el sentido de tener streams: las
direcciones se derivan, no hay una tx de deploy.

Este smoke no reemplaza una prueba de escritura: para crear/cobrar/cancelar
contra Preprod hace falta una wallet de prueba con tADA y firma real.

También hay un E2E opt-in contra el sitio desplegado y Preprod:

```bash
PREPROD_LIVE=1 npx playwright test e2e/preprod-live.spec.ts --project=desktop
```

Abre `caudalapp.vercel.app/app`, agrega una cuenta de prueba efímera, elige
“Para cobrar” y verifica que el panel carga leyendo Preprod. No firma ni envía
transacciones. Resultado local: **1 passed**.

## Pasaporte de ingresos

```bash
npm run typecheck
npm test                    # incluye canonical, métricas, firma y reconstrucción
npx playwright test e2e/passport.spec.ts
just passport-verify passport.json
```

Cubre:

- canonicalización determinista y rechazo de números no finitos;
- métricas de streams activas/cerradas y modo privado;
- firma real con `MeshWallet`, alteración del payload y vínculo con
  red/script/policy/pkh;
- reconstrucción del historial desde la actividad (activas, cierres, foto
  temporal, duplicados y otro trabajador);
- verificador público: JSON inválido, firma válida y tampering;
- CLI: misma canonicalización y verificación que la app.

El pasaporte **no cambia el contrato**: los tests Aiken y los flujos del core
siguen siendo los mismos.

## Equipo unificado

```bash
npm test
npx playwright test e2e/team.spec.ts
```

Cubre:

- migración de `caudal:roster` y `caudal:contacts` a `caudal:team`;
- storage local, merge por dirección, alta/edición/borrado y totales;
- parser CSV/TSV con autodetección de delimitador, cuenta interna, comillas,
  comas, punto y coma, tabulación, BOM y CRLF;
- alias en español/inglés, valores por defecto, datos sin cabecera y límite de
  500 filas;
- errores por fila (nombre, dirección, red, monto, días, duplicados) y por
  archivo (vacío, columnas faltantes, demasiadas filas);
- componente: preview, import, pegado, reemplazo, uso, edición y borrado;
- dashboard: nómina mensual, bloqueado, devengado, pagado, cobertura y próximo
  cierre;
- E2E: una empresa local importa, pega y usa un miembro sin crear streams.

El equipo **no firma ni mueve fondos**: no hay transacciones en este flujo.

## Cobertura

| Métrica    | Valor  | Umbral |
| ---------- | ------ | ------ |
| Statements | 87,15% | 60%    |
| Branches   | 76,11% | 50%    |
| Functions  | 92,21% | 60%    |
| Lines      | 90,46% | 60%    |

`blueprint.generated.ts` queda excluido por ser generado.

## Tests Aiken (46 checks)

Cubren, entre otros:

- recibo y vector compartido con la app;
- `Claim`, `Cancel` y `ClaimFinal` con NFT, continuación y pagos;
- **`Cancel` con lower forjado y upper finito**: subpaga (falla) y paga al
  upper (pasa); upper no finito, ventana > 30 min y rango invertido (fallan);
- cancelación con 0 devengado, con devengado parcial y con stream terminada;
- que la pausa no bloquee cobros y sí bloquee aperturas;
- mint con fee, firma, datum, seed único y pausa;
- quema total del recibo y rechazo de outputs que lo conserven.

El E2E del devnet (`just test`) arma una cancelación forjada sin pago, verifica
que el ledger la rechace y después ejecuta la cancelación honesta. En la corrida
local: **13 tests off-chain, 3 archivos, 162 s**, sin skips del devnet.

## Límites de esta verificación

- No hay pruebas dinámicas de escritura contra Preprod ni firma con una wallet real.
  El E2E de escritura corre contra Yaci DevKit.
- El validador nuevo (`8cce57fa…`) todavía no se usó para crear streams en
  Preprod; las 2 streams existentes están en la dirección anterior y requieren
  el plan de migración de [`on-chain.md`](on-chain.md#migración-de-las-2-streams-de-preprod).
- La app desplegada se probó en **modo lectura** contra Preprod con una cuenta efímera sin fondos.
- No se probó RLS de Supabase contra un proyecto real.
- No se hizo pentest, fuzzing ni prueba de carga.
- Los E2E simulan la wallet CIP-30 e interceptan Koios; verifican UI y flujo,
  no la red.

Estos límites están alineados con [`security-audit.md`](security-audit.md): la
revisión es interna y estática, no una auditoría externa formal.
