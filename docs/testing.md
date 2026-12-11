# Testing

## 1. Estrategia

| Capa        | Herramienta              | Qué cubre                                                                   |
| ----------- | ------------------------ | --------------------------------------------------------------------------- |
| Lógica pura | Vitest                   | Modelo, errores, config, criptografía, roles, agrupación.                   |
| Cardano     | Vitest (`node`)          | Scripts, datums, partes de tx, build con provider fake, flujo de colateral. |
| Proxy       | Vitest (`node`)          | Allowlist, rate limit y reenvío GET/POST a Koios.                           |
| Componentes | Vitest + Testing Library | Login, roles, formularios, panel admin, actividad.                          |
| E2E         | Playwright               | Landing, login, app, dashboard admin, mobile y desktop.                     |

No hay llamadas a preprod en tests: providers, Koios y wallets se reemplazan por
fixtures o mocks. Los tests del validador Aiken viven en `on-chain/` y el CI de
este repo los ejecuta junto con los del frontend.

## 2. Comandos

```bash
npm run test            # Vitest, una pasada
npm run test:watch      # watch
npm run test:coverage   # cobertura V8
npm run test:e2e        # Playwright desktop + mobile
npm run test:e2e:ui     # UI de Playwright
npm run smoke:preprod   # smoke de solo lectura contra Preprod
```

`smoke:preprod` no firma ni envía transacciones: verifica Koios, Settings,
script derivado, datums y recibos NFT. Requiere `.env` con los `PUBLIC_*` y no
se ejecuta en CI.

## 3. Configuración de Vitest

Archivo: `vitest.config.ts`.

- Entorno por defecto: **jsdom** (`http://localhost:3000`).
- `include`: `src/**/*.test.{ts,tsx}`.
- `exclude`: `e2e/**`, `node_modules/**`, `dist/**`.
- `setupFiles`: `src/test/setup.ts`.
- `envDir`: `src/test/env` (vacío) para **no** leer el `.env` del proyecto.
- Variables `PUBLIC_*` de test: inline en `test.env` del propio config.
- Alias: `events`, `stream` (polyfills de Mesh).
- Cobertura: V8, `src/lib/**/*.ts`, excluye `blueprint.generated.ts`.
- Umbrales: statements/functions/lines **60**, branches **50**.

`src/test/setup.ts`:

- limpia Testing Library, `localStorage` y `sessionStorage` después de cada test;
- define `matchMedia` y `crypto.randomUUID` si faltan.

## 4. Mapa de tests unitarios y de componentes

| Archivo                                    | Cubre                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| `src/lib/app/model.test.ts`                | Devengado, disponible, fee, formato ADA, duración, totales.                       |
| `src/lib/app/errors.test.ts`               | Traducción de errores de red, ledger, wallet, Supabase, etc.                      |
| `src/lib/app/vault-crypto.test.ts`         | Argon2id + AES-GCM: round-trip, salt/IV, passphrase incorrecta.                   |
| `src/lib/app/session.test.ts`              | Roles, cuentas locales, migración, mnemonic corto, bloqueo en mainnet.            |
| `src/lib/app/session.derive.test.ts`       | Derivación de wallet desde mnemonic (node).                                       |
| `src/lib/app/recipients.test.ts`           | Prioridad dirección guardada → on-chain → enterprise.                             |
| `src/lib/app/admin.test.ts`                | Agrupación de empresas/trabajadores, resumen, alias.                              |
| `src/lib/app/csv.test.ts`                  | Escape RFC 4180, CSV de empresas/trabajadores/actividad y nombre de archivo.      |
| `src/lib/app/useStreams.test.tsx`          | Carga, create/claim/cancel, errores, entrega ambigua.                             |
| `src/lib/app/useProtocolActivity.test.tsx` | Carga perezosa, paginación, refresh, error.                                       |
| `src/lib/app/cloud.test.tsx`               | Vault: unlock, add/edit/remove/import, sesión, RLS.                               |
| `src/lib/cardano/config.test.ts`           | Provider, fee, settings, tesorería, red/mainnet, `missingConfig`.                 |
| `src/lib/cardano/chain.test.ts`            | Decode de datum, devengado, fee, lovelace.                                        |
| `src/lib/cardano/chain.fetchers.test.ts`   | `fetchStreams`, `fetchSettingsUtxo`, `fetchPaused`.                               |
| `src/lib/cardano/scripts.test.ts`          | Derivación de la policy del NFT, del validador, hash y dirección.                 |
| `src/lib/cardano/tx.test.ts`               | Partes de create (mint+seed), claim, claimFinal, cancel + build smoke.            |
| `src/lib/cardano/tx.flow.test.ts`          | Wrappers, colateral automático, cierre final, errores.                            |
| `src/lib/cardano/activity.test.ts`         | Clasificación apertura/cobro/cierre, filtro NFT, entrada gastada, límite, saltos. |
| `src/lib/api/rateLimit.test.ts`            | Ventana fija: límite, reinicio, claves y poda.                                    |
| `src/lib/api/koiosProxy.test.ts`           | Allowlist, GET/POST, rate limit, retry/cache, upstream por red, 413 y 502.        |
| `src/lib/http/retry.test.ts`               | Backoff, `Retry-After`, 5xx, errores de red y no-reintento de 4xx.                |
| `src/lib/http/concurrency.test.ts`         | Orden, límite de concurrencia, vacío y límites inválidos.                         |
| `src/components/AppShell.test.tsx`         | Login, roles, cuentas locales, banners, acciones.                                 |
| `src/components/AdminDashboard.test.tsx`   | Resumen, solapas, tablas, actividad, alias, pausa.                                |

### Tests de Cardano

- **Partes puras:** `createStreamParts`, `claimStreamParts`,
  `claimFinalStreamParts`, `cancelStreamParts` no usan red. Se validan outputs,
  datum, seed, continuation, NFT de recibo (mint/preserva/burn), fee de creación,
  required signers y validez.
- **Recibo compartido:** un test vector compara `streamReceipt` (Mesh
  `resolveDataHash`) con el hash que calcula Aiken (incluye seed).
- **Build smoke:** `TxBuilder` con provider fake, payer snapshot,
  `DEFAULT_V3_COST_MODEL_LIST` y `evaluator: null`. Se deserializa la tx y se
  inspeccionan outputs/datum.
- **Flujo:** `createStreamTx`, `claimStreamTx`, `cancelStreamTx` con
  `./chain` mockeado (`getProvider`, `fetchSettingsUtxo`,
  `clearProviderCache`). Cubre lectura de Settings al crear, split de colateral,
  cierre final y errores de fondos.
- No se evalúa el script: el ledger lo hace en la tx final. Los tests del
  contrato están en `on-chain/` (38 checks con `aiken check`).

## 5. Tests E2E

Config: `playwright.config.ts`.

- Proyectos: **desktop** (Desktop Chrome) y **mobile** (Pixel 7, Chromium).
- `baseURL`: `http://localhost:4322` (o `PLAYWRIGHT_PORT`).
- `webServer`: `npm run dev -- --port 4322` con `ASTRO_DEV_BACKGROUND=1` y un
  env determinista (provider, Settings, tesorería, comisión, admin).
- `reuseExistingServer: !CI`, retries 2 en CI, workers 2 en CI.
- Trace en el primer retry.

### Wallet falsa

`e2e/wallet.ts` inyecta `window.cardano.lace` antes de cargar la página:

- `getNetworkId() = 0`;
- `getChangeAddress()` = una dirección preprod fija;
- métodos de firma/envío vacíos.

La misma wallet está en `PUBLIC_ADMIN_ADDRESSES` del webServer, así que también
puede actuar como admin.

### Mocks de Koios

Los tests interceptan `**/api/koios/**` y responden JSON. No hay red.

- `landing.spec.ts`: hero, CTA, nav, menú móvil, FAQ y overflow horizontal.
- `app.spec.ts`: login, conexión de wallet, roles, cuentas locales, logout.
- `admin.spec.ts`: empresas, trabajadores, actividad, alias y estado vacío.
  El mock devuelve `address_info` (stream), `address_txs` y `tx_info`
  (metadata y outputs).

### Escenarios

- Desktop y mobile comparten los mismos tests.
- En mobile se valida que el dashboard no desborde y que los botones se puedan
  clickear (se centra el elemento antes del click).
- No se firma ni se envía ninguna transacción real.

## 6. CI

`.github/workflows/ci.yml` tiene dos jobs.

Frontend:

```text
npm ci --ignore-scripts
npm run typecheck
npm run format:check
npm run test
npm run build
npm run audit
npx playwright install --with-deps chromium
npm run test:e2e
```

On-chain (`on-chain/`):

```text
aiken check
aiken build
cp on-chain/plutus.json blueprint/plutus.json
git diff --exit-code -- on-chain/plutus.json blueprint/plutus.json
```

- Node 22, caché de npm; Aiken 1.1.24 vía `aiken-lang/setup-aiken`.
- `permissions: contents: read` y `checkout` sin credenciales persistidas.
- Acciones pinneadas por SHA.
- `npm ci --ignore-scripts` y `npm run audit` (0 high/moderate; 4 low documentadas).
- Dependabot semanal para npm y GitHub Actions.
- Timeout 20 minutos (frontend) y 15 (on-chain).
- Playwright usa Chromium; el proyecto mobile es Pixel 7 (Chromium), no WebKit.
- `e2e/pwa.spec.ts` verifica manifest, icono 192 y registro del service worker.
- `e2e/a11y.spec.ts` corre axe A/AA en landing/app/docs (desktop y mobile) y falla ante critical/serious.
- `e2e/auth-pages.spec.ts` verifica forgot/reset/change y las páginas 404 en es/en.
- `e2e/docs.spec.ts` verifica `/docs` y `/en/docs`: render, TOC, cambio de idioma y ausencia de overflow 16:9.
- `e2e/preprod-live.spec.ts` es opt-in (`PREPROD_LIVE=1`): prueba el deploy real contra Preprod en modo lectura.

## 7. Cobertura actual

Última corrida local:

| Métrica    | Valor   | Umbral |
| ---------- | ------- | ------ |
| Statements | 87,54 % | 60 %   |
| Branches   | 75,57 % | 50 %   |
| Functions  | 92,26 % | 60 %   |
| Lines      | 91,00 % | 60 %   |

- `src/lib/app`: ~87 % statements; `admin` ~98 %, `useStreams` ~85 % y
  `useProtocolActivity` por encima del 85 %.
- `src/lib/cardano`: ~86 % statements; `tx.ts` ~94 %, `chain.ts` ~91 %,
  `activity.ts` ~91 %. `fetchStreams` filtra UTxOs sin el NFT de recibo.
- `blueprint.generated.ts` se excluye.

## 8. Fixtures

`src/test/fixtures.ts` define:

- direcciones y PKHs de empresa, trabajador, tesorería y script;
- policy/token/address de Settings;
- `PROTOCOL` (parámetros de preprod);
- `makeStream` con datum inline;
- `SETTINGS_UTXO`;
- `payerUtxos`;
- `makeViewStream`;
- `FIXED_NOW`, `STREAM_START`, `STREAM_END`.

Los tests de Cardano usan `// @vitest-environment node` cuando dependen de
`core-cst`.

## 9. Trampas conocidas

- **core-cst en jsdom:** `applyParamsToScript`, `serializeAddress` y
  `resolveDataHash` fallan en jsdom. Esos tests corren en `node` (`scripts`,
  `tx`, `activity`, `chain`, `session.derive`, `vault-crypto`).
- **MeshWallet en jsdom:** la derivación desde mnemonic falla; usar node
  (`session.derive.test.ts`).
- **Mock de `@meshsdk/core`:** si se mockea, incluir todos los named exports que
  importa el módulo o usar `importOriginal`. En `AppShell.test.tsx` se mockea
  `useProtocolActivity` para no cargar `chain`.
- **Env de test:** `vitest.config.ts` define las `PUBLIC_*` inline; no dependen
  del `.env` local.
- **Playwright + Astro:** sin `ASTRO_DEV_BACKGROUND=1`, Astro se va a background
  y Playwright cree que el server murió.
- **Nombre de wallet:** Mesh resuelve por la clave de `window.cardano`
  (`lace`), no por el `name` visible.
- **`tx_info` con dos formas:** `fetchAddressTxs` y `fetchUTxOs` usan el mismo
  endpoint; el mock distingue por `_assets`.
- **Overflow mobile:** un `truncate` sin `min-w-0` en un flex/grid item puede
  ensanchar la página y romper los clicks. Ya corregido en las columnas del
  panel; tenerlo en cuenta al agregar tablas.

## 10. Cómo agregar tests

1. Colocar `*.test.ts`/`*.test.tsx` al lado del módulo.
2. Usar fixtures existentes; no llamar a preprod.
3. Si el módulo usa `core-cst`, agregar `// @vitest-environment node`.
4. Para providers, mockear `getProvider` o el módulo `./chain` con
   `importOriginal`.
5. Para componentes, mockear hooks de cadena y usar Testing Library.
6. Para E2E, reutilizar `installFakeWallet` y el patrón de rutas de
   `admin.spec.ts`.
7. Correr `npm run test:coverage` y `npm run test:e2e` antes de commitear.
