# Operaciones

## 1. Requisitos

- Node.js **>= 22.23.4**
- npm
- Una wallet CIP-30 en **preprod** (Lace o Eternl) para operar
- tADA de preprod para fee/colateral ([faucet](https://docs.cardano.org/cardano-testnets/tools/faucet))

## 2. Setup local

```bash
git clone https://github.com/marcoszinga94/caudal-app.git
cd caudal-app
npm ci
cp .env.example .env
# completar .env
npm run dev
```

El proyecto usa el servidor de desarrollo en background:

```bash
npx astro dev --background
npx astro dev status
npx astro dev logs
npx astro dev stop
```

Sin `--background`, Astro puede auto-fondearse a background cuando detecta un
agente. Playwright fuerza el modo foreground con `ASTRO_DEV_BACKGROUND=1`.

Build y preview:

```bash
npm run build
npm run preview
```

`predev` y `prebuild` ejecutan `bundle-blueprint` y regeneran
`src/lib/cardano/blueprint.generated.ts`.

## 3. Variables de entorno

Todas las `PUBLIC_*` se **inlinean en build**. Cambiar una variable en el host
no alcanza: hay que redeployar.

| Variable                     | Obligatoria | Default      | Descripción                                                                        |
| ---------------------------- | ----------- | ------------ | ---------------------------------------------------------------------------------- |
| `PUBLIC_PROVIDER`            | No          | `koios`      | Solo `koios` en el cliente. Blockfrost/Demeter requieren proxy server-side.        |
| `PUBLIC_NETWORK`             | No          | `preprod`    | `preprod` o `mainnet`. Mainnet exige el flag de abajo.                             |
| `PUBLIC_MAINNET_ENABLED`     | No          | `false`      | Habilita mainnet; sin `true`, la app se queda en preprod.                          |
| `PUBLIC_KOIOS_URL`           | No          | `/api/koios` | URL absoluta o path del proxy.                                                     |
| `PUBLIC_SETTINGS_POLICY_ID`  | Sí          | —            | Policy del NFT de Settings.                                                        |
| `PUBLIC_SETTINGS_TOKEN_NAME` | No          | `settings`   | Asset name **legible**; la app lo pasa a hex. No usar el hex que imprime el CLI.   |
| `PUBLIC_SETTINGS_ADDRESS`    | Recomendada | —            | Para leer la pausa. Sin esto, `paused = null`.                                     |
| `PUBLIC_TREASURY_ADDRESS`    | Sí          | —            | Dirección que cobra la comisión; también parametriza la policy.                    |
| `PUBLIC_CREATE_FEE_BPS`      | No          | `75`         | Comisión al abrir, en bps (0–1000). Cambia la policy ID y la dirección del stream. |
| `PUBLIC_ADMIN_ADDRESSES`     | No          | —            | Direcciones admin separadas por coma.                                              |
| `PUBLIC_SUPABASE_URL`        | No          | —            | Vault cifrado (opcional).                                                          |
| `PUBLIC_SUPABASE_ANON_KEY`   | No          | —            | Clave pública de Supabase.                                                         |

`PUBLIC_FEE_BPS` quedó **deprecada**. El script se deriva siempre con
`fee_bps = 0` y la comisión la exige la policy del NFT de recibo al crear.

### Qué cambia la dirección del script

| Cambio                       | ¿Cambia el script?                                         |
| ---------------------------- | ---------------------------------------------------------- |
| Blueprint / validador Aiken  | Sí                                                         |
| `PUBLIC_SETTINGS_POLICY_ID`  | Sí                                                         |
| `PUBLIC_SETTINGS_TOKEN_NAME` | Sí                                                         |
| `PUBLIC_TREASURY_ADDRESS`    | Sí (policy ID + stream; también el destino de la comisión) |
| `PUBLIC_SETTINGS_ADDRESS`    | No (solo lectura de pausa)                                 |
| `PUBLIC_CREATE_FEE_BPS`      | Sí (policy ID + stream)                                    |
| `PUBLIC_ADMIN_ADDRESSES`     | No                                                         |

Si cambia la dirección, las streams viejas quedan en la dirección anterior y
dejan de verse en la app. Para el demo hay que recrearlas.

## 4. Providers y proxy de Koios

Koios público no manda CORS en los GET, así que el navegador no puede llamarlo
directo. La app usa un proxy **mismo-origen**:

- `astro dev` / `astro preview`: proxy de Vite en `astro.config.mjs`.
- Vercel: función `api/koios/[...path].ts` (allowlist + rate limit).
- Netlify: redirect en `netlify.toml` (sin rate limit; es fallback).
- Otro host: proxear `/api/koios/*` a
  `https://preprod.koios.rest/api/v1/*`, o apuntar `PUBLIC_KOIOS_URL` a una URL
  absoluta con CORS.

`PublicKoiosProvider` extiende `KoiosProvider` y elimina el header
`Authorization: Bearer undefined` que Mesh agrega con el constructor de URL.

El proxy está limitado a los endpoints que usa la app: `tip`, `epoch_params`,
`address_info`, `address_txs`, `tx_info`, `tx_cbor`, `tx_utxos`, `block_info`,
`credential_utxos` y `submittx`. `tx_utxos` se usa para leer la entrada gastada
en los cierres de la actividad.

La función de Vercel aplica una allowlist y un límite de **120 requests por
minuto por IP**, 40 cada 10 segundos y 10 envíos (`submittx`) por minuto; al
exceder devuelve `429` con `Retry-After`. El WAF del proyecto tiene una regla
activa de 120/min por IP sobre `/api/koios/`; el plan Hobby permite solo una
regla de rate limit, por eso el burst y los envíos se aplican en la función.
El estado de esos límites es por instancia; el WAF es el límite de perímetro.

La función deriva la IP de `x-real-ip` (que Vercel fija en el borde) y cae a
`x-forwarded-for`. Fuera de Vercel esa cabecera es spoofeable: el despliegue
debe quedar detrás de un proxy/WAF que la sanee, o ese límite no debe
considerarse confiable.

Vercel entrega el catch-all `[...path]` también como query `...path=tip`; el
proxy descarta ese parámetro antes de reenviar para que PostgREST no lo
interprete como tree path.

### Mainnet

La app queda en preprod por defecto. Para mainnet, seguir
[`mainnet-checklist.md`](mainnet-checklist.md): cargar `PUBLIC_NETWORK=mainnet`,
`PUBLIC_MAINNET_ENABLED=true`, Settings/tesorería de mainnet y redeploy. En dev
local, el proxy de Vite usa `KOIOS_TARGET` (default preprod):

```bash
KOIOS_TARGET=https://api.koios.rest/api/v1 npm run dev
```

## Páginas de autenticación

Para que los emails de recuperación/verificación lleguen de verdad, configurá
Resend como SMTP: [`email-resend.md`](email-resend.md).

- `/forgot-password` (y `/en/forgot-password`): pide el email y envía el link de
  recuperación.
- `/reset-password` (y `/en/reset-password`): destino del link de Supabase;
  permite definir la contraseña nueva.
- `/change-password` (y `/en/change-password`): cambio de contraseña con sesión
  iniciada.
- `404.astro` y `es/404.astro`: páginas de error con navegación de vuelta.
- Las páginas de auth llevan `noindex` y no se cachean en el service worker.

## PWA y exportación

- `public/manifest.webmanifest` + iconos 192/512/maskable: app instalable.
- `public/sw.js`: precarga manifest/iconos y cachea `/_astro`; las navegaciones
  son network-first con fallback al shell. **No** cachea `/api/` ni requests
  cross-origin (Supabase).
- Al cambiar el shell o los assets, bumpear `CACHE` en `public/sw.js`.
- `sw.js` se sirve con `no-cache`; el manifest con `max-age=3600`.
- El CSV del panel admin se genera en el navegador (empresas, trabajadores o
  actividad) y se descarga con BOM UTF-8; no pasa por el backend.

Las lecturas usan `fetchWithRetry` (3 intentos, backoff exponencial + jitter y
`Retry-After`); la actividad consulta hasta 4 txs en paralelo. El proxy cachea
`tip` 1 s, `epoch_params` 60 s y `block_info` 10 s. `submittx` no se reintenta
para no duplicar un envío.

### Settings desde la app

El panel admin puede leer, proponer y aplicar `pause_protocol`. Requiere:

- `PUBLIC_SETTINGS_SEED_TX_HASH` y `PUBLIC_SETTINGS_SEED_OUTPUT_INDEX` (seed UTxO
  del deploy de Settings).
- `PUBLIC_SETTINGS_AUTH_KEY_HASH` (la wallet admin que firma).
- `PUBLIC_SETTINGS_APPLY_DELAY` (ms).

El flujo es en dos pasos: **proponer** y, cuando vence la ventana de la
propuesta, **aplicar**. La ventana de validez de la propuesta es de 60 s
(`PROPOSE_TTL_MS`) más `PUBLIC_SETTINGS_APPLY_DELAY`; el panel habilita
“Aplicar” recién cuando el **tiempo de la cadena** alcanza `next_apply`, no con
el reloj local. La UI muestra el estado pendiente y la hora de apply. Sin esos
envs el panel solo lee la pausa.

### Alias compartidos

Ejecutar [`supabase/aliases.sql`](../supabase/aliases.sql) (o el `schema.sql`
completo) para crear `public.aliases` con RLS. En el panel admin, “Compartir
alias” sube los alias locales a la cuenta de Supabase autenticada; los alias
compartidos se mezclan al abrir el panel. Sin sesión de nube se usan solo los
locales.

### Formato y lint

- `npm run format` — Prettier sobre `src`, `e2e`, docs y configs.
- `npm run format:check` — gate de CI.
- `npm run lint` — typecheck + format check. ESLint queda pendiente.

### WAF de Vercel (configurado)

Regla activa `Rate limit Koios proxy`: path `pre` `/api/koios/`, `fixed_window`
de 60 s, 120 requests, clave `ip`. Se creó con la API del proyecto:

```bash
vercel api /v1/security/firewall/config -X PATCH \
  -q projectId=prj_GRDCEoPYT7rWJYn6ExtBjQRB2HIW \
  -q teamId=team_L3nB56thZcHSaX5fDmVRNjvY \
  --input docs/vercel-firewall.json
```

El cuerpo de la regla está versionado en
[`vercel-firewall.json`](vercel-firewall.json). Es un PATCH de inserción: en un
proyecto donde la regla ya existe, no lo repitas (Hobby permite **una sola**
regla de rate limit). En Pro/Enterprise conviene agregar `Rate limit Koios
burst` (10 s/40) y `Rate limit Koios submissions` (60 s/10).

### Blockfrost / Demeter

El cliente **no** soporta Blockfrost ni Demeter: sus API keys quedarían en el
bundle público. Para usarlos hay que mover el provider a un proxy server-side
(ver `docs/security-audit.md`, S-01). Si `PUBLIC_PROVIDER` no es `koios`, la app
muestra configuración faltante y deshabilita las acciones.

Para límites globales o tokens de provider conviene un proxy con almacenamiento
compartido o el WAF del hosting.

## 5. Supabase (opcional)

1. Crear un proyecto en <https://supabase.com>.
2. Ejecutar [`supabase/schema.sql`](../supabase/schema.sql) en el SQL Editor.
3. En Authentication → URL Configuration, agregar **solo** orígenes exactos:
   - Site URL: `https://<tu-app>`
   - Redirect URLs: `https://<tu-app>/app`, `https://<tu-app>/en/app`,
     `https://<tu-app>/reset-password`, `https://<tu-app>/en/reset-password`,
     `http://localhost:4321/app`, `http://localhost:4321/en/app` y
     `http://localhost:4321/reset-password`.
   - Evitar wildcards de preview. El cliente usa PKCE; el link debe abrirse en
     el mismo navegador. Las páginas `/forgot-password` y `/change-password`
     usan la sesión de Supabase, no necesitan redirect propio.
4. Copiar Project URL y anon public key.
5. Cargar `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_ANON_KEY` y redeployar.

El esquema crea:

- `vaults` (salt, verifier, verifier_iv) por usuario;
- `vault_accounts` (label, ciphertext, iv) por cuenta;
- RLS por `auth.uid() = user_id`;
- trigger `touch_updated_at`.

Cifrado: Argon2id (3 iteraciones, 64 MiB, 1 lane) → clave de 32 bytes →
AES-256-GCM. Salt de 16 bytes, IV de 12 bytes. La passphrase nunca se envía.
Al crear un vault se exigen al menos 12 caracteres; las bóvedas existentes
conservan su contraseña.

Si Supabase no está configurado, la sección “Cuentas en la nube” no se muestra.

## 6. Blueprint

`blueprint/plutus.json` es el CIP-57 del validador `stream`.
`scripts/bundle-blueprint.mjs` lo convierte en un módulo TS para que la app
derive la dirección sin leer archivos en runtime.

Actualizar:

```bash
# en caudal-app/on-chain
aiken check
aiken build

# en caudal-app
cp on-chain/plutus.json blueprint/plutus.json
npm run bundle-blueprint
npm run build
```

## 7. Deploy

### Vercel

- Framework: Astro.
- Build: `npm run build`.
- Output: `dist`.
- Rewrite de `/api/koios` en `vercel.json`.
- Cargar todas las `PUBLIC_*` en Project Settings → Environment Variables.
- Deploy automático en cada push a `main`.

### Netlify

- Detecta `netlify.toml`.
- Build: `npm run build`; publish: `dist`.
- Redirect de `/api/koios`.
- Cargar las `PUBLIC_*` en Site Settings → Environment.

### Cloudflare Pages / host genérico

- Build: `npm run build`; output: `dist`.
- Configurar el proxy `/api/koios` o usar una URL absoluta con CORS.
- Cargar las `PUBLIC_*` en el panel.

La app es **estática**: no hay servidor Node en producción. El único “backend”
es el proxy de Koios y, opcionalmente, Supabase.

## 8. Instancia de Settings

La instancia de Settings se despliega con el CLI de `contracts-library`, que no
está incluido en este repo. La app solo consume los valores `PUBLIC_SETTINGS_*`
que imprime ese deploy; después, el panel admin puede proponer y aplicar la
pausa on-chain.

El CLI imprime:

```text
PUBLIC_SETTINGS_POLICY_ID=...
PUBLIC_SETTINGS_ADDRESS=...
PUBLIC_SETTINGS_TOKEN_NAME=73657474696e6773
```

Ojo: el CLI imprime el token name en **hex**. En el frontend
`PUBLIC_SETTINGS_TOKEN_NAME` se espera **legible** (`settings`); el código lo
convierte a hex. Si pegás el hex, se codifica dos veces y cambia la dirección
del script. La pausa es un `propose` +
`apply` firmado por la key admin; el delay mínimo se define al inicializar.

## 9. Parámetros actuales

| Elemento         | Valor                                                                                                          |
| ---------------- | -------------------------------------------------------------------------------------------------------------- |
| NFT policy ID    | `6a3fc04e6579a224c1711696e60fa4cefe154396f3f569c5fe52aa39`                                                     |
| Stream script    | `addr_test1wzxvu4l67grfvgmjexwmvgsd3jl6u9rfkz2l7jp45jtts0gmhlp48`                                              |
| Stream hash      | `8cce57faf206962372c99db6220d8cbfae1469b095ff4835a496b83d`                                                     |
| Settings policy  | `b12ef0f8e9886f2e8952c27b1be2d2ec84a245d7faf169fd93b773ce`                                                     |
| Settings address | `addr_test1wzcjau8caxyx7t5f2tp8kxlz6tkgfgj96la0z60ajwmh8nsd074lg`                                              |
| Tesorería        | `addr_test1qrgyvm9kfkk0gv5esy42c89qdsqhjrvuv7vlxe6hjyfca28f5730ntrmweutnz5ztaa36z9p0fhgvfj3wy500glw2v5swe0gqf` |
| Comisión         | 0,75 % al abrir; se condona si queda debajo de 1,5 ADA                                                         |
| Fee por cobro    | 0                                                                                                              |
| Red              | preprod                                                                                                        |

Estos valores se derivan del blueprint actual; si el contrato cambió y no se
redesplegó, hay que desplegar `stream` y `stream_nft` antes de crear streams.
Cambiar la comisión o la tesorería cambia la policy ID y la dirección del
stream. La dirección anterior (`addr_test1wzpjkduv…` / `832b378c…`) es la del
fix previo a S-14: la app nueva no lee esa dirección; las 2 streams que quedan
allí se cobran con la versión anterior o se recrean (ver
[`on-chain.md`](on-chain.md#migración-de-las-2-streams-de-preprod)). La versión
más vieja (`addr_test1wzkp0…` / `ac17b162…`) no usaba NFT y tenía la comisión
app-enforced.

El deploy de referencia es <https://caudalapp.vercel.app>.

## 10. Checklist de demo

1. Wallet de empresa con tADA de preprod (>= 10 ADA + comisión).
2. Wallet de trabajador con tADA para fee/colateral (>= 10 ADA).
3. Crear una stream de 600 ADA a 30 días.
4. Ver la comisión de 4,50 ADA en tesorería.
5. Como trabajador, ver el saldo devengándose y cobrar.
6. Como empresa, cancelar y mostrar el reembolso.
7. Como admin, abrir Empresas, Trabajadores y Actividad.
8. Pausar desde el CLI y mostrar que el cobro se bloquea.
9. Reanudar con `unpause`.

## 11. Troubleshooting

| Síntoma                                 | Causa probable                                                | Solución                                                      |
| --------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------- |
| “Falta configurar la app”               | Falta `PUBLIC_SETTINGS_POLICY_ID` o `PUBLIC_TREASURY_ADDRESS` | Completar y redeployar.                                       |
| Koios 403                               | Header `Authorization` con token undefined                    | El provider lo elimina; revisar URL/proxy.                    |
| CORS en host propio                     | Falta proxy `/api/koios`                                      | Configurar la función/redirect.                               |
| 429 / “red saturada”                    | Rate limit de Koios o del proxy                               | El proxy reintenta 429/5xx con backoff; si persiste, esperar. |
| “La wallet está en mainnet”             | Wallet en red incorrecta                                      | Cambiar a preprod.                                            |
| “No UTxOs” / sin colateral              | Wallet vacía o un solo UTxO                                   | Fondear; la app separa 5 ADA si hay ~8.                       |
| “No pudimos preparar la wallet”         | El split no se incluyó a tiempo                               | Esperar y reintentar.                                         |
| “Monto muy chico”                       | Output bajo min-UTxO                                          | Esperar más devengado.                                        |
| “Queda menos del mínimo para continuar” | La continuación quedaría < 1,5 ADA                            | Cobrar antes o usar **Cobrar y cerrar** al terminar.          |
| “No encontré el UTxO de Settings”       | Settings no desplegado o env viejo                            | Correr `settings-init` y actualizar env.                      |
| Apertura deshabilitada                  | Protocolo pausado                                             | `unpause` desde el CLI. Los cobros siguen funcionando.        |
| Streams viejas no aparecen              | Dirección de script anterior                                  | Recrear contra la dirección nueva.                            |
| El admin no ve el dashboard             | Rol inicial “empresa”                                         | Elegir la solapa **Admin**.                                   |
| El link de Supabase expira              | Magic link vencido                                            | Pedir uno nuevo.                                              |
| “Contraseña del vault incorrecta”       | Passphrase distinta                                           | No se puede recuperar; crear otro vault.                      |
| E2E falla al iniciar el server          | Astro en background                                           | Playwright usa `ASTRO_DEV_BACKGROUND=1`.                      |
| Cambio de env no impacta                | `PUBLIC_*` inlineadas en build                                | Rebuild/redeploy.                                             |

## 12. Seguridad operativa

- No commitear `.env`.
- No poner secretos en `PUBLIC_*`: se embeben en el bundle. Ver
  [`security-audit.md`](security-audit.md).
- El proxy `/api/koios` está limitado a los endpoints de la app, solo GET/POST,
  120 req/min, 40 cada 10 s y 10 envíos/min por IP, más el WAF de 120/min
  (S-02).
- Vercel y Netlify definen HSTS, `frame-ancestors`, `nosniff`, `Referrer-Policy`
  y `Permissions-Policy`. La CSP con hashes la genera Astro en un `<meta>`;
  `script-src`/`style-src` no usan `'unsafe-inline'` y no hay atributos `style`
  inline (S-06).
- El WAF aplica 120/min por IP sobre `/api/koios/`; el burst y los envíos se
  limitan en la función (S-02).
- Mainnet está bloqueada por defecto; las direcciones de otra red y las cuentas
  locales de prueba se rechazan.
- No usar frases de mainnet en las cuentas de prueba.
- Las cuentas locales viven solo en `sessionStorage` (se borran al cerrar la
  pestaña). La app limpia copias viejas de `localStorage`. Las de la nube van
  cifradas.
- `PUBLIC_ADMIN_ADDRESSES` y las direcciones on-chain son públicas.
- El vault depende de Supabase Auth + RLS; sin RLS correcta, no usarlo.
- La comisión de creación es trustless: la exige `stream_nft`; el script actual no la puede omitir.
