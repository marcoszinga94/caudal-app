# Verificación reproducible

Resultado de la última corrida local sobre `main` (diciembre de 2026). No se
firmaron ni enviaron transacciones reales contra Preprod: los tests de Cardano
usan fixtures, providers fake y wallets simuladas.

## Comandos y resultados

```bash
npm ci --ignore-scripts
npm run typecheck          # 0 errores, 0 warnings
npm test                   # 29 archivos, 255 tests
npm run test:coverage      # 87,54 % statements · 75,48 % branches
                           # 92,70 % functions · 90,92 % lines
npm run build              # 14 páginas
npm run audit              # 0 high/critical · 4 low
npx playwright test        # 48 passed, 4 skipped (desktop + mobile)
cd on-chain && aiken check # 44 checks, 0 errores
cd on-chain && aiken build # blueprint reproducible
```

El workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) corre
frontend y on-chain en jobs separados:

- **Frontend:** `typecheck`, `format:check`, `test`, `build`, `audit`,
  `test:e2e`.
- **On-chain:** `aiken check`, `aiken build` y `git diff` contra
  `blueprint/plutus.json`.

## Cobertura

| Métrica    | Valor  | Umbral |
| ---------- | ------ | ------ |
| Statements | 87,54% | 60%    |
| Branches   | 75,48% | 50%    |
| Functions  | 92,70% | 60%    |
| Lines      | 90,92% | 60%    |

`blueprint.generated.ts` queda excluido por ser generado.

## Tests Aiken (44)

Cubren, entre otros:

- recibo y vector compartido con la app;
- `Claim`, `Cancel` y `ClaimFinal` con NFT, continuación y pagos;
- que la pausa no bloquee cobros y sí bloquee aperturas;
- mint con fee, firma, datum, seed único y pausa;
- quema total del recibo y rechazo de outputs que lo conserven.

## Límites de esta verificación

- No hay pruebas dinámicas contra Preprod ni firma con una wallet real.
- No se probó RLS de Supabase contra un proyecto real.
- No se hizo pentest, fuzzing ni prueba de carga.
- Los E2E simulan la wallet CIP-30 e interceptan Koios; verifican UI y flujo,
  no la red.

Estos límites están alineados con [`security-audit.md`](security-audit.md): la
revisión es interna y estática, no una auditoría externa formal.
