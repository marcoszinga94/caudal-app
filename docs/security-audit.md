# Revisión de seguridad interna

> Esta es una **revisión interna estática** del código y la configuración. No es
> una auditoría externa formal: no incluye pentest, fuzzing, pruebas dinámicas
> contra Preprod ni pruebas de RLS contra un Supabase real. Los límites se
> detallan en la sección 9.

## 1. Resumen ejecutivo

Revisión **estática** de la app, la configuración, el CI, el esquema de Supabase,
las dependencias y el contrato. No se ejecutaron exploits, no se usó mainnet y
no se probó Supabase en vivo.

**No se encontró un camino directo para sacar fondos del contrato sin una firma
requerida.** La revisión más reciente sí encontró una vulnerabilidad **Alta** en
`Cancel` (S-14): una empresa podía forjar el lower bound de la validez para
pagar 0 al trabajador. Está **corregida** y cubierta por tests Aiken y por un
caso E2E que intenta la cancelación maliciosa. El validador mantiene las
invariantes principales: solo el `recipient` cobra, solo el `sender` cancela, el
devengado tiene clamp, la continuación es única y el monto exacto, y la pausa se
respeta.

Los riesgos más importantes son de **negocio y confianza**, no de pérdida
directa de fondos:

1. La creación era permissionless: se podía esquivar la comisión y “spoofear”
   una empresa; **mitigado** con `stream_nft` (S-03).
2. El soporte de Blockfrost/Demeter en el cliente exponía la key en el bundle;
   **mitigado** al removerlo (S-01).
3. El proxy de Koios tiene allowlist, solo GET/POST, WAF de 120/min por IP y
   límites de burst/envíos en código (S-02).
4. El CI no fijaba permisos mínimos ni credenciales no persistidas; **mitigado**
   (S-04).
5. Las cuentas locales son efímeras: viven solo en `sessionStorage` y se borran
   al cerrar la pestaña. La passphrase del vault tiene mínimo y confirmación
   de cuenta de prueba (S-05 mitigado).

> Estado de remediación: S-01 a S-13 mitigados; S-14 corregido. El orden está
> en [`roadmap.md`](roadmap.md).

## 2. Alcance y método

**Revisado**

- `src/` completo: componentes, hooks, modelo, Cardano, vault y admin.
- `astro.config.mjs`, `vercel.json`, `netlify.toml`, `package.json`,
  `playwright.config.ts`, `vitest.config.ts`.
- `.github/workflows/ci.yml`.
- `supabase/schema.sql`.
- `scripts/bundle-blueprint.mjs`.
- `blueprint/plutus.json` y `on-chain/validators/stream.ak`.
- `npm audit` (prod y full) e inspección de `dist/_astro`.
- Búsqueda de secretos en archivos versionados y de patrones peligrosos
  (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`).

**No incluido**

- Pentest dinámico, fuzzing ni explotación real.
- Auditoría formal del ledger/wallet extension.
- Seguridad de Koios, Blockfrost, Demeter, Vercel, Netlify o Supabase como
  plataformas.
- Prueba de RLS contra un proyecto Supabase real.
- Escaneo de todo el historial de git.
- Mainnet (la app no lo soporta).

## 3. Activos y actores

| Activo                        | Riesgo principal                                           |
| ----------------------------- | ---------------------------------------------------------- |
| Fondos en el script de stream | Gasto no autorizado, doble cobro, continuación inválida.   |
| Wallet del usuario            | Firma de una tx maliciosa o phishing.                      |
| Seeds de prueba               | Robo por XSS/acceso local; reutilización de una seed real. |
| Vault Supabase                | Fuga de ciphertext + passphrase débil.                     |
| Comisión del protocolo        | Bypass de la comisión de creación.                         |
| Dashboard/logs                | Datos falsos, empresas suplantadas, comisión inflada.      |
| Disponibilidad                | Abuso del proxy, rate limits, DoS.                         |
| Repositorio/CI                | Supply chain, token de GitHub, build comprometido.         |

Actores: empresa, trabajador, admin, usuario anónimo on-chain, atacante con
acceso al navegador/dispositivo, dependencia comprometida, PR malicioso,
proveedor comprometido y atacante de red.

## 4. Escala de severidad

| Nivel       | Criterio                                                         |
| ----------- | ---------------------------------------------------------------- |
| **Crítica** | Pérdida directa de fondos o takeover sin interacción.            |
| **Alta**    | Pérdida/bypass significativo, credenciales, supply chain o seed. |
| **Media**   | Defensa en profundidad, privacidad, disponibilidad o datos.      |
| **Baja**    | Higiene, errores operativos menores.                             |
| **Info**    | Sin impacto directo; deuda o confusión.                          |

## 5. Hallazgos

| ID   | Severidad              | Área         | Hallazgo                                                                         |
| ---- | ---------------------- | ------------ | -------------------------------------------------------------------------------- |
| S-01 | **Alta** (condicional) | Config       | Claves de Blockfrost/Demeter en el bundle (mitigado).                            |
| S-02 | **Alta**               | Red          | WAF 120/min + burst/envíos en código; allowlist (hecho).                         |
| S-03 | **Alta**               | Protocolo    | Creación permissionless: bypass de comisión y sender spoofing (mitigado).        |
| S-04 | **Alta/Media**         | CI           | Permisos mínimos, checkout sin credenciales y audit gate (hecho).                |
| S-05 | **Alta/Media**         | Seeds        | Passphrase con mínimo, confirmación y cuentas locales efímeras por defecto.      |
| S-06 | **Media**              | Web          | CSP con hashes; scripts sin `'unsafe-inline'` (hecho).                           |
| S-07 | **Media**              | Supabase     | PKCE y labels cifrados; legacy se migra al desbloquear.                          |
| S-08 | **Media**              | Dependencias | 4 low en polyfills; 0 high/moderate (hecho).                                     |
| S-09 | **Media**              | Integridad   | Streams y actividad filtradas; cierres con partes (hecho).                       |
| S-10 | **Media/Baja**         | Inputs       | Topes de monto, precisión y fee (hecho).                                         |
| S-11 | **Baja**               | Build        | Blueprint validado y parseado en runtime (mitigado).                             |
| S-12 | **Baja**               | Higiene      | Detalle de errores y clipboard sin manejo.                                       |
| S-13 | **Info**               | Config       | `koiosToken` y `feeFor` eliminados; `PUBLIC_FEE_BPS` deprecada.                  |
| S-14 | **Alta**               | Protocolo    | `Cancel` liquidaba con el lower bound forjable: podía pagar 0 (corregido).       |
| S-15 | **Baja/Media**         | Protocolo    | `stream_nft` no fija la dirección del output con el NFT (residual).              |
| S-16 | **Media**              | Protocolo    | Sin máximo de ventana de validez; acotado en `Cancel` (residual en claims).      |
| S-17 | **Info**               | Protocolo    | Min-UTxO y outputs extra: el ledger y el valor exacto ya los cubren.             |
| S-18 | **Info**               | Protocolo    | Unicidad de seed y recibo: ya cubierta por diseño.                               |
| S-19 | **Info**               | Producto     | Pasaporte de ingresos: datos públicos + firma CIP-30; sin estado on-chain nuevo. |

## 6. Detalle

### S-01 — Claves de provider en el bundle

**Estado: mitigado.** Se removió el soporte de Blockfrost/Demeter del cliente.
`getProvider` rechaza cualquier provider que no sea `koios`, las keys ya no se
leen de `config` y `.env.example` no las incluye. Para usar esos providers hay
que hacerlo desde un proxy server-side.

**Descripción original.** Las credenciales de Blockfrost/Demeter se leían de
variables `PUBLIC_*`, que Vite/Astro embeben en el JavaScript del navegador. Si
se habilitaba uno de esos providers, la key era extraíble por cualquier
visitante.

**Evidencia original.**

- `src/lib/cardano/config.ts:31-32` leía `PUBLIC_BLOCKFROST_PROJECT_ID` y
  `PUBLIC_DEMETER_API_KEY`.
- `src/lib/cardano/chain.ts:47-70` construía el provider en el cliente.
- Si se configuraban, quedaban en `dist/_astro/*.js` como cualquier `PUBLIC_*`.

**Impacto.** Abuso de cuota/facturación, agotamiento de rate limits y acceso a
la cuenta del provider. No permite firmar por el usuario ni tocar el contrato.

**Probabilidad.** Baja: el cliente rechaza providers distintos de Koios. El
riesgo reaparece si se reintroduce el soporte sin un proxy server-side.

**Fix.** No usar claves de provider en un frontend público. Opciones:

1. Mantener Koios público (sin key).
2. Proxy serverless/edge con la key como secreto y endpoints allowlisteados.
3. Si se usa una key, restringirla por IP/dominio, rotarla y monitorear.

**Aceptación.** Un build con Blockfrost/Demeter no contiene la key; el proxy
funciona; `.env.example` advierte que `PUBLIC_*` es público. **Cumplido:** el
cliente solo acepta Koios y no hay keys de provider en el bundle.

---

### S-02 — Proxy Koios abierto

**Estado: mitigado.** La app ya no reescribe un comodín a Koios: `/api/koios/*`
lo atiende `api/koios/[...path].ts`, que usa `createKoiosHandlers`
(`src/lib/api/koiosProxy.ts`). El proxy aplica una allowlist de endpoints
(`KOIOS_ENDPOINTS`), solo acepta GET/POST y limita a **120 requests por minuto
por IP**, 40 cada 10 s y 10 envíos `submittx`/min; al exceder devuelve `429` con
`Retry-After`. El WAF de Vercel tiene una regla activa `Rate limit Koios proxy`
(120/min por IP sobre `/api/koios/`), así que el perímetro ya no depende solo
de la memoria de cada instancia. El plan Hobby permite **una sola** regla de
rate limit; por eso el burst y los envíos se aplican en la función. Netlify
mantiene redirects sin rate limit como fallback. La IP del límite sale de
`x-real-ip` (fijada por Vercel) con fallback a `x-forwarded-for`; fuera de
Vercel esa cabecera es spoofeable, así que el perímetro debe sanearla.

**Descripción original.** `/api/koios/*` se reescribía a la API pública de Koios
sin allowlist, autenticación ni rate limit. Cualquiera podía usar el dominio como
relay gratuito.

**Evidencia original.**

- `vercel.json:3-8`: `source: "/api/koios/:path*"` → `https://preprod.koios.rest/api/v1/:path*`.
- `netlify.toml:6-10`: redirect equivalente con `force = true`.
- No había middleware, WAF, límite de requests ni lista de endpoints.

**Evidencia actual.**

- `api/koios/[...path].ts` y `src/lib/api/koiosProxy.ts`: allowlist, métodos y
  rate limit.
- `src/lib/api/rateLimit.ts`: ventana fija con poda de claves vencidas.
- `vercel.json`: sin rewrites de `/api/koios/*`.
- WAF del proyecto: regla `Rate limit Koios proxy`, `fixed_window` 60 s, 120
  req, key `ip`, activa y válida.
- `netlify.toml`: redirects de fallback, sin rate limit.

**Impacto.** Abuso de rate limits compartidos, degradación del servicio para los
usuarios reales, posibilidad de que Koios bloquee el dominio/IP y consumo de
recursos. No expone datos privados (Koios es público). La allowlist y el límite
reducen la superficie; el perímetro real sigue dependiendo del hosting.

**Probabilidad.** Media: el WAF corta a 120/min por IP y la función agrega
burst/envíos; un atacante con muchas IPs todavía puede generar carga, pero el
abuso trivial con `curl` queda acotado.

**Fix.** Allowlist de endpoints y métodos usados por la app, rate limit por IP y
WAF del hosting. **Hecho:** allowlist, métodos, límites en código y WAF de
120/min. **Hardening opcional:** en Pro/Enterprise, agregar reglas WAF para el
burst y `submittx` (Hobby permite una sola regla).

**Aceptación.** Endpoints fuera de la allowlist devuelven 404/405; hay límite de
requests; la app sigue funcionando; se monitorea el uso anómalo. **Cumplido:**
WAF 120/min, burst/envíos en código y 404 para endpoints fuera de la allowlist.

---

### S-03 — Creación permissionless: fee bypass y sender spoofing

**Estado: mitigado.** Implementado con la opción A del
[`ADR 0001`](adr/0001-trustless-creation-fee.md): la policy `stream_nft` emite un
NFT de recibo por stream, exige firma del sender, `total == lovelace(output)`,
`withdrawn == 0` y el fee a tesorería. El validador `stream` exige el NFT, lo
preserva al cobrar y lo quema al cancelar.

**Descripción original.** El contrato validaba `Claim` y `Cancel`, pero **no** la
creación. La comisión de 0,75 % la agregaba la app en `createStreamParts`.
Cualquiera podía construir la tx de apertura sin el output a tesorería o crear
un UTxO en el script con un datum que nombre a otra empresa/trabajador.

**Evidencia original.**

- `src/lib/cardano/tx.ts`: el output `create-fee` lo armaba la app.
- El validador `stream` no tenía regla de creación; solo `spend`.
- `src/lib/cardano/chain.ts`: `fetchStreams` acepta cualquier UTxO con datum
  inline en la dirección del script.
- `src/lib/app/admin.ts` agrupa por `sender`/`recipient` sin verificar origen.
- La comisión mostrada era una estimación sobre `total`.

**Impacto.**

- Pérdida de la comisión de plataforma (bypass).
- Empresas/trabajadores falsos en el dashboard y en la actividad.
- Streams “regaladas” por un atacante a nombre de una empresa, con fines de
  confusión o ingeniería social.
- Estadísticas de comisión infladas.

No hay robo directo del contrato: las reglas de `Claim`/`Cancel` siguen
vigentes y requieren firmas.

**Probabilidad original.** Alta para bypass de comisión; media para spoofing.
**Actual:** baja para el bypass (la policy lo impide); el spoofing de datos
históricos/de actividad puede persistir hasta validar los UTxOs (S-09).

**Fix.**

1. Validador de creación o minting policy que exija:
   - firma del `sender`;
   - output a tesorería por la comisión;
   - coherencia `lovelace(output) == total` y `withdrawn == 0`.
2. Mientras no exista, validar en la app `lovelace + withdrawn == total`,
   `total > 0`, `start < end`, `withdrawn <= total` y marcar streams “no
   verificadas”.
3. Calcular la comisión real desde los outputs a tesorería/actividad, no desde
   `total`.

**Aceptación.** Una tx de apertura sin comisión falla on-chain; una stream con
sender no autorizado no se cuenta; la comisión mostrada coincide con la
tesorería.

---

### S-04 — CI sin permisos mínimos ni credenciales no persistidas

**Estado: mitigado.** El workflow declara `permissions: contents: read`,
`persist-credentials: false`, acciones pinneadas por SHA, `npm ci
--ignore-scripts`, `npm run audit` con allowlist y Dependabot semanal.

**Descripción original.** El workflow no declaraba `permissions`, usaba acciones
por tag y `actions/checkout` persistía el token en `.git/config` por defecto.
`npm ci` ejecutaba install scripts de dependencias. No había auditoría de
dependencias ni regla de revisión.

**Evidencia original.**

- `.github/workflows/ci.yml:13-25`: `checkout@v4`, `setup-node@v4`, `npm ci`,
  build y E2E; sin `permissions`, sin `persist-credentials: false`, sin pin por
  SHA, sin `npm audit`.
- No había Dependabot/Renovate ni CODEOWNERS.

**Impacto.** Una dependencia comprometida o un PR de misma rama podría usar el
token para modificar el repo; una acción comprometida podría ejecutar código en
CI; el build no tiene gate de vulnerabilidades. No hay secretos de producción en
CI, lo que limita el impacto.

**Probabilidad.** Media (supply chain); el repo es público y el workflow corre en
PRs.

**Fix.**

- `permissions: contents: read` a nivel workflow/job.
- `actions/checkout` con `persist-credentials: false`.
- Pinear acciones por SHA.
- Evaluar `npm ci --ignore-scripts` (y correr los scripts necesarios aparte).
- `npm audit --omit=dev --audit-level=high` con allowlist documentada.
- Dependabot/Renovate + branch protection + revisión obligatoria.

**Aceptación.** Workflow con permisos mínimos, sin credenciales persistidas,
acciones pinneadas y gate de auditoría. **Cumplido.**

---

### S-05 — Seeds de prueba y passphrase

**Estado: mitigado.** Al crear un vault nuevo se exigen 12 caracteres; el
formulario de cuentas (local y nube) exige confirmar que es una cuenta de prueba
antes de guardar. Las cuentas locales viven **solo en `sessionStorage`** y
desaparecen al cerrar la pestaña; ya no se persisten en `localStorage` y la app
limpia copias viejas.

**Descripción original.** Las cuentas locales se guardaban en `localStorage` en
texto plano. El vault de Supabase cifra bien, pero no exigía una passphrase
fuerte. La UI advertía que son cuentas de prueba, pero un usuario podía
ignorarlo.

**Evidencia.**

- `src/lib/app/session.ts:121-133`: `localStorage` con `{ label, words }`.
- `src/components/AppShell.tsx:525,812`: advertencia de “solo Preprod”.
- `src/components/AppShell.tsx:677-679`: input `password` sin política de
  longitud/fuerza.
- `src/lib/app/cloud.ts:79-81`: magic link.
- `src/lib/app/vault-crypto.ts:33-38`: Argon2id 3 iteraciones, 64 MiB, 1 lane.

**Impacto.** Un XSS o acceso al dispositivo roba seeds; si la seed es real, los
fondos quedan comprometidos. Si Supabase filtra el vault, una passphrase débil
se puede brute-forzar offline. El diseño es “test-only”, pero el riesgo de uso
indebido es real.

**Probabilidad.** Media para uso indebido; baja para un ataque dirigido si el
usuario sigue la advertencia.

**Fix.**

- Exigir passphrase de 12+ caracteres con medidor de fuerza y confirmación.
- Checkbox explícito “es una cuenta de prueba” antes de guardar.
- Guardar cuentas locales cifradas o solo en memoria; no persistir por defecto.
- Advertir que una seed de mainnet nunca debe usarse.
- Evaluar passkey/2FA para el vault.

**Aceptación.** Passphrase débil rechazada; cuentas locales cifradas o efímeras;
confirmación explícita; advertencia visible. **Cumplido:** efímeras en
`sessionStorage`, sin persistencia local.

---

### S-06 — CSP y headers

**Estado: mitigado.** Astro genera una CSP con hashes SHA-256 en un `<meta>` por
página (`security.csp` en `astro.config.mjs`). `script-src` queda en `'self'`
`'wasm-unsafe-eval'` + hashes; **no** incluye `'unsafe-inline'`. `style-src`
queda en `'self'` + hashes y **no** hay `style-src-attr`: los atributos `style`
inline se bloquean. Los delays y anchos dinámicos se resolvieron con atributos
`data-*`, clases y CSSOM (`element.style.width`), sin `style` en el HTML. El
bootstrap `has-js` pasó a `public/has-js.js` para no depender de un inline. El
header CSP de Vercel/Netlify queda solo con `frame-ancestors 'none'` porque esa
directiva se ignora en `<meta>`.

**Descripción original.** No había Content-Security-Policy, `frame-ancestors`,
`Permissions-Policy` ni HSTS definidos por la app. Vercel solo agregaba el header
de cache del proxy; Netlify `nosniff` y `Referrer-Policy`.

**Evidencia original.**

- `vercel.json:9-19`: solo `x-vercel-enable-rewrite-caching`.
- `netlify.toml:15-19`: `X-Content-Type-Options` y `Referrer-Policy`.
- `src/layouts/Layout.astro`: scripts inline (`has-js`, reveal).

**Evidencia actual.**

- `astro.config.mjs`: `security.csp` con directivas y recursos.
- `dist/index.html` y `dist/app/index.html`: `<meta http-equiv="content-security-policy">`
  con hashes; `script-src`/`style-src` sin `'unsafe-inline'` y **0 atributos
  `style`**.
- `src/layouts/Layout.astro` + `public/has-js.js`: bootstrap externo.
- `vercel.json` / `netlify.toml`: `Content-Security-Policy: frame-ancestors 'none'`
  y el resto de headers.

**Impacto.** Si aparece un XSS, no hay defensa en profundidad para robar la
sesión de Supabase o las seeds locales; clickjacking; fugas por referrer.
Vercel/Netlify pueden agregar algunos headers por defecto, pero no una CSP.

**Probabilidad.** Media (requiere un XSS o un iframe malicioso).

**Fix.** CSP con hashes/nonces, headers y prueba en producción. **Hecho:**
`script-src` y `style-src` sin `'unsafe-inline'`; los atributos `style` inline
quedan bloqueados.

**Aceptación.** Headers presentes, sin violaciones de CSP en landing/app/admin,
y el flujo de wallet/Supabase funciona. **Cumplido:** build/preview sin errores
de CSP, 0 atributos `style`, cuenta local (Mesh/WASM) y barra dinámica probadas.

---

### S-07 — Supabase: flujo, redirects y labels

**Estado: mitigado.** El cliente usa `flowType: "pkce"`; la documentación exige
redirects exactos. El label real de cada cuenta va cifrado en el payload y la
columna plana `label` queda en `"Cuenta"`. Al desbloquear, las filas legacy se
re-cifran y migran.

**Descripción original.** El cliente usaba la configuración por defecto de
Supabase (`persistSession`, `detectSessionInUrl`), sin PKCE explícito. El magic
link usa `window.location.origin`; la allowlist de redirects depende del
proyecto. Los labels de las cuentas se guardan en texto plano.

**Evidencia actual.**

- `src/lib/app/cloud.ts`: `flowType: "pkce"` y `encodePayload`/`decodePayload`.
- `src/lib/app/cloud.ts`: el magic link usa `/app` y el reset usa
  `/reset-password` (o `/en/reset-password`).
- `supabase/schema.sql`: `label` sigue existiendo, pero las filas nuevas guardan
  `"Cuenta"`; el label real está en el ciphertext.

**Impacto.** El token del magic link queda en el fragmento de la URL/historial;
un XSS puede robar la sesión; una allowlist amplia (por ejemplo, previews con
wildcard) podría recibir links; los labels pueden revelar nombres o roles.

**Probabilidad.** Media para XSS/misconfig; baja para el resto.

**Fix.**

- `flowType: "pkce"`.
- Allowlist exacta de redirects (producción y localhost); evitar wildcards de
  preview.
- Considerar sesión en cookie `httpOnly` con un backend si se necesita mayor
  protección.
- Cifrar labels o no guardar nombres sensibles.
- Documentar rate limits de magic link y monitoreo de auth.

**Aceptación.** PKCE activo; redirects exactos; labels cifrados o ausentes;
prueba de login en producción. **Cumplido** para nuevas cuentas y migración
legacy al desbloquear.

---

### S-08 — Dependencias y auditoría continua

**Estado: mitigado.** `npm audit` queda en **0 high, 0 moderate y 4 low** (0
críticas). Los highs de `undici`/`@fastify/busboy` se resolvieron con un
`overrides` de npm que fija `undici@6.29.2` solo bajo
`@connectrpc/connect-node`; las moderate de `svgo`/`css-select`/`css-what` se
resolvieron fijando `css-select@7.0.0` y `css-what@8.1.0` bajo `svgo`. Las 4 low
restantes (`browserify-sign`, `create-ecdh`, `crypto-browserify`, `elliptic`)
son polyfills de navegador que usa Mesh; no hay fix sin reemplazar
`crypto-browserify` por WebCrypto. El gate `npm run audit` falla ante cualquier
high/critical nuevo y verifica que `undici`/`busboy` no estén en `dist/_astro`.

**Descripción original.** `npm audit` reportaba 14 advisories: **2 high, 8
moderate y 4 low**, 0 críticas. Las high (`undici`, `@fastify/busboy`) venían de
dependencias Node de `@meshsdk/core`; no aparecían en `dist/_astro`. Las
moderate de `astro`/`svgo`/`css-*` eran de build. Las low de
`crypto-browserify`/`elliptic` sí están en el bundle.

**Evidencia original.**

- `npm audit`: `@fastify/busboy` high, `undici` high; `astro`, `svgo`,
  `css-select`, `css-what`, `@connectrpc/connect-node`, `@utxorpc/sdk`,
  `@meshsdk/*` moderate; `crypto-browserify`, `elliptic`, `browserify-sign`,
  `create-ecdh` low.
- Inspección del bundle: `undici`/`busboy` = 0 ocurrencias; `elliptic` = 7,
  `crypto-browserify` = 1.
- `.github/workflows/ci.yml` no corría `npm audit`.

**Evidencia actual.**

- `package.json`: `overrides` para `undici`, `css-select` y `css-what`.
- `npm audit`: **0 high, 0 moderate, 4 low**.
- `scripts/audit.mjs`: gate sin allowlist de highs; valida que los paquetes
  Node-only no estén en el bundle.
- `.github/workflows/ci.yml` ejecuta el gate y Dependabot sigue activo.

**Impacto.** Riesgo de supply chain/build/CI; las high no estaban en el
navegador. Las 4 low restantes están en polyfills de Mesh y no tienen un exploit
conocido directo en este uso.

**Probabilidad.** Baja para el runtime del navegador; el build/CI queda cubierto
por el gate.

**Fix.**

- `overrides` de npm para las dependencias con fix disponible.
- Gate `npm audit` sin allowlist de highs.
- Dependabot semanal.
- **Pendiente como hardening:** reemplazar `crypto-browserify` por
  WebCrypto/PBKDF2 si Mesh lo permite. No usar `npm audit fix --force` sin
  pruebas.

**Aceptación.** CI falla ante advisories nuevos no exceptuados; dependencias
actualizadas y testeadas; bundle sin regresiones. **Cumplido:** 0
high/moderate, 4 low documentadas.

---

### S-09 — Integridad de dashboard y actividad

**Estado: mitigado.** `fetchStreams` descarta UTxOs sin el NFT de recibo; la
actividad filtra aperturas/cobros por el NFT. Los cierres leen la entrada
gastada (`tx_utxos`) y muestran empresa/trabajador. La comisión del resumen es
una estimación que coincide con la policy actual (misma fee/monto).

**Descripción original.** El dashboard y la actividad confiaban en cualquier
UTxO/datum de la dirección del script. No validaban coherencia de valor/datum ni
origen. La comisión del resumen era una estimación.

**Evidencia actual.**

- `src/lib/cardano/chain.ts`: `fetchStreams` filtra por `nftPolicyId`.
- `src/lib/cardano/activity.ts`: filtra aperturas/cobros por el NFT y lee la
  entrada gastada de los cierres vía `tx_utxos`.
- `src/components/AdminDashboard.tsx` y `src/lib/app/useStreams.ts`: comisión
  estimada sobre `total`.
- `src/lib/app/admin.ts`: agrupa los streams ya filtrados.

**Impacto.** Streams/empresas/trabajadores falsos, estadísticas infladas,
actividad engañosa y confusión operativa. No hay robo directo.

**Probabilidad.** Media (requiere fondear un UTxO falso).

**Fix.**

- Validar `lovelace + withdrawn == total`, `total > 0`, `start < end`,
  `withdrawn <= total`; ignorar o marcar lo inconsistente.
- S-03 ya autentica el origen; resta validar/flaggear UTxOs históricos y
  calcular comisiones reales.
- Calcular comisión real desde outputs a tesorería; etiquetar “estimado” lo que
  no se pueda verificar.
- Evaluar un registro/indexer propio para el dashboard.

**Aceptación.** UTxOs inválidos no se muestran como streams; la comisión coincide
con la tesorería o está marcada como estimada. **Cumplido:** streams y actividad
filtrados; cierres completos con `tx_utxos`; la estimación coincide con la
policy.

---

### S-10 — Límites de monto/precisión y tope de fee

**Estado: mitigado.** El formulario, el store y `createStreamParts` validan
monto seguro (10 ADA–1.000.000.000 ADA) y duración 1–365. `PUBLIC_CREATE_FEE_BPS`
se rechaza si supera 1.000 bps (10 %).

**Descripción original.** El formulario validaba mínimo 10 ADA y días 1–365,
pero no ponía tope al monto. Usaba `Number` y `toLovelace`; montos enormes
perdían precisión. `PUBLIC_CREATE_FEE_BPS` no tenía tope.

**Evidencia.**

- `src/components/AppShell.tsx:877-901`.
- `src/lib/app/model.ts` (`toLovelace`, `feeLovelace`).
- `src/lib/cardano/config.ts:40`.

**Impacto.** Un usuario podría crear una stream con un monto redondeado distinto
al que creía; un typo en el fee (por ejemplo `7500` en vez de `75`) cobra 75 %.
No es robo, pero sí error costoso.

**Probabilidad.** Baja/Media (error de usuario o de configuración).

**Fix.** Parsear ADA como string/BigInt, imponer un máximo razonable, validar en
el store y no solo en el form, y limitar `PUBLIC_CREATE_FEE_BPS` (por ejemplo
0–1000) con advertencia si está fuera de rango.

**Aceptación.** Montos y fee fuera de rango se rechazan con un mensaje claro;
tests de precisión. **Cumplido.**

---

### S-11 — Blueprint embebido como JSON crudo

**Estado: mitigado.** `bundle-blueprint.mjs` valida que el JSON tenga
validadores y emite `JSON.parse("<json>")`; un blueprint inválido falla el
build.

**Descripción original.** `bundle-blueprint.mjs` insertaba el contenido de
`blueprint/plutus.json` directamente en un módulo TS.

**Evidencia original.** `scripts/bundle-blueprint.mjs`:
`export const blueprint: unknown = ${json};`.

**Impacto.** Un blueprint comprometido podía inyectar propiedades especiales
(por ejemplo `__proto__`) o romper el bundle. El archivo es un artefacto de
build confiable, pero es parte de la cadena de suministro.

**Fix.** Validar el JSON, emitir una cadena parseada en runtime y fallar el
build si no hay validadores. **Cumplido.** Queda comparar el blueprint con el
del repo de contratos en CI como hardening adicional.

**Aceptación.** Un blueprint inválido falla el build; no hay interpolación
cruda.

---

### S-12 — Higiene de errores y clipboard

**Descripción.** Los errores técnicos incluyen mensajes, código, detalles,
respuesta del provider y causa; se muestran en “Detalle técnico” y se loguean en
consola. El copiado de la dirección del script no maneja el rechazo del
clipboard.

**Evidencia.**

- `src/lib/app/errors.ts` (`console.error`, `describeError`).
- `src/components/AppShell.tsx` (`navigator.clipboard.writeText`).

**Impacto.** Exposición de detalles internos/proveedor; no hay secretos ni
claves. Un fallo de clipboard genera una promesa rechazada sin feedback.

**Probabilidad.** Baja.

**Fix.** Redactar/capear el detalle, evitar log en producción o gatearlo, y
envolver el clipboard en try/catch con feedback.

**Aceptación.** El detalle no incluye datos sensibles; el copiado muestra error
si falla.

---

### S-13 — Config deprecada/inerte

**Estado: mitigado.** Se eliminaron `config.koiosToken` y `feeFor`; la app ya no
lee `PUBLIC_KOIOS_TOKEN`. `PUBLIC_FEE_BPS` queda documentada como deprecada
porque puede seguir en entornos viejos, pero el código no la usa.

**Descripción original.** `config.koiosToken` se leía pero no se usaba;
`PUBLIC_FEE_BPS` quedó deprecada; `feeFor` de `chain.ts` no se usaba en
producción.

**Evidencia original.** `src/lib/cardano/config.ts:33`; docs/operations;
`chain.ts:135`.

**Impacto.** Confusión y falsas expectativas (creer que el token de Koios sube
el rate limit o que `PUBLIC_FEE_BPS` sigue activo). Sin impacto de seguridad
directo.

**Fix.** Eliminar o implementar; actualizar `.env.example` y docs.
**Cumplido** para `koiosToken` y `feeFor`; `PUBLIC_FEE_BPS` queda como nota
histórica.

**Aceptación.** Sin variables inertes; documentación coincide con el código.

### S-14 — `Cancel` subpaga con un lower bound forjado

**Estado: corregido.** `Cancel` liquida con el **upper bound** finito y exige
`upper - lower <= 30 min`. Tests Aiken:
`fail_cancel_with_forged_lower_bound_underpays`,
`cancel_with_forged_lower_bound_pays_the_upper_bound`,
`fail_cancel_with_unbounded_upper`, `fail_cancel_with_window_too_wide`. El E2E
del devnet arma la cancelación forjada y verifica que el ledger la rechace.

**Descripción original.** El validador calculaba `now = finite_now(tx)`, el
lower bound de la validez, también en `Cancel`. Una empresa podía firmar una
cancelación con `lower = start` (donde no se devengó nada) y `upper = ahora`.
La transacción es válida porque el tiempo real cae dentro del intervalo, el
contrato calculaba `accrued(start) = 0`, pagaba 0 al trabajador y devolvía todo
a la empresa. La app usaba una ventana de 15 minutos, pero el contrato no exigía
esa ventana: una empresa que armara la tx por fuera de la app podía explotarlo.

**Evidencia original.** `on-chain/validators/stream.ak:89` (`let now =
finite_now(tx)`); `Cancel` usaba ese `now` para `owed`.

**Impacto.** Pérdida total de lo devengado y no cobrado al momento de cancelar.
No permite sacar fondos de una stream ajena: solo la empresa puede cancelar y
solo se lleva el remanente que le corresponde, pero se apropia del salario
devengado del trabajador.

**Exploit.** `lower = start`, `upper = ahora`, `withdrawn = 0`, sin output al
recipient. Antes del fix: `owed = 0`, la tx pasaba y el trabajador cobraba 0.

**Fix.** `Cancel` usa `finite_cancel_now(tx)`: exige lower y upper finitos,
`upper >= lower` y una ventana máxima de 30 minutos; devuelve `upper`. Como el
ledger garantiza que el tiempo real de validación está dentro del intervalo,
`upper >= ahora` y `accrued(upper) >= accrued(ahora)`. La app y el CLI calculan
el pago con el mismo upper y la app usa una ventana de cancelación de 5 minutos
para acotar el sobrepago. `Claim` y `ClaimFinal` no cambian: `Claim` sigue con
el lower (la stream continúa y no hay pérdida) y `ClaimFinal` paga
`total - withdrawn`.

**Trade-off.** La empresa puede pagar hasta la ventana de sobrepago (5 min en la
app, 30 min máximo on-chain). Es un costo acotado y lo elige la propia empresa
al firmar; la alternativa (exigir firma del recipient en `Cancel`) hacía la
cancelación bilateral y rompía el flujo actual.

**Aceptación.** Un sender malicioso no puede cancelar por menos de lo devengado
al tiempo actual de la cadena; hay tests Aiken y E2E que lo prueban; Claim,
ClaimFinal, pausa y la app siguen verdes.

## 7. Dependencias

| Paquete                          | Severidad | Alcance      | ¿En bundle? | Fix                                        |
| -------------------------------- | --------- | ------------ | ----------- | ------------------------------------------ |
| `undici`                         | High      | Node/CI      | No          | Esperar Mesh / evaluar upgrade; allowlist. |
| `@fastify/busboy`                | High      | Node/CI      | No          | Igual.                                     |
| `@meshsdk/*`                     | Moderate  | Node/browser | Parcial     | Evaluar versión 2.x / upstream.            |
| `@connectrpc/connect-node`       | Moderate  | Node         | No          | Upstream.                                  |
| `@utxorpc/sdk`                   | Moderate  | Node         | No          | Upstream.                                  |
| `astro` / `svgo` / `css-*`       | Moderate  | Build        | No          | Actualizar Astro cuando sea compatible.    |
| `crypto-browserify` / `elliptic` | Low       | Browser      | Sí          | Evaluar reemplazo por WebCrypto.           |

IDs principales: `GHSA-x8mw-p69m-v3mx` (`@fastify/busboy`),
`GHSA-g9mf-h72j-4rw9` y `GHSA-vrm6-8vpv-qv8q` (`undici`), y
`GHSA-848j-6mx2-7j84` (`elliptic`). `npm audit` no debe ejecutarse con
`--force` sin pruebas: los fixes propuestos son downgrades mayores.

## 8. Controles positivos

- **Contrato:** firmas requeridas, devengado con clamp, continuación única y
  exacta, `withdrawn` monótono, pausa vía reference input y solo ADA + NFT de
  recibo (el mint rechaza tokens ajenos). Los tests Aiken viven en el repo.
- **UI:** React escapa texto; no hay `dangerouslySetInnerHTML`, `eval` ni
  `new Function`.
- **Sin terceros en runtime:** fuentes e iconos bundleados; no hay analytics ni
  scripts externos.
- **Links externos** con `rel="noreferrer"` (incluye `noopener`).
- **Wallet:** se exige el `networkId` configurado (`preprod` por defecto);
  mainnet requiere habilitarla explícitamente y está bloqueada por defecto.
- **Vault:** Argon2id + AES-256-GCM, salt/IV aleatorios, clave no extraíble,
  passphrase nunca enviada.
- **Supabase:** RLS por `auth.uid()`; solo anon key en el cliente; no hay
  service_role.
- **Secretos:** `.env` ignorado; no se encontraron claves en archivos
  versionados.
- **Browser:** `process.env` reemplazado por `{}`; sin source maps en `dist`.
- **CI:** lockfile + `npm ci`; typecheck, tests, build y E2E.
- **Admin:** el panel lee datos públicos y la wallet autorizada firma la
  propuesta y la aplicación de la pausa; sin esa firma no hay cambio.
- **Dependencias high:** no están en el bundle del navegador.

## 9. Riesgo residual y fuera de alcance

- No se probó RLS contra un Supabase real; el esquema se revisó estáticamente.
- No se escaneó todo el historial de git; solo el árbol actual.
- No se hizo pentest, fuzzing ni prueba de DoS.
- No se auditaron el ledger, la wallet extension, Koios, Vercel, Netlify ni
  Supabase como plataformas.
- La app opera en preprod; mainnet está bloqueada por defecto y un deploy real
  subiría la severidad de S-05, S-01 y S-07.
- La comisión de creación ya es trustless (S-03). Las 2 streams de la dirección
  anterior (`832b378c…`, previa al fix de S-14) no se migran automáticamente: se
  cobran con la versión previa de la app o se recrean; el detalle está en
  [`on-chain.md`](on-chain.md#migración-de-las-2-streams-de-preprod).
- Los datos del dashboard son on-chain públicos y pueden ser spoofeados hasta
  S-03/S-09.

## 10. Orden de remediación

El orden completo, con criterios de aceptación, está en
[`roadmap.md`](roadmap.md). Resumen:

1. S-03 — autenticar creación y comisión on-chain.
2. S-01 — sacar claves de provider del bundle.
3. S-02 — cerrar el proxy Koios.
4. S-04 — endurecer CI.
5. S-05 — proteger seeds y passphrases.
6. S-06 — CSP y headers.
7. S-07 — Supabase PKCE/redirects/labels.
8. S-08 — dependencias y auditoría continua.
9. S-09 — validar dashboard y comisión real.
10. S-10 — límites de monto y fee.
11. S-11 — blueprint bundling seguro.
12. S-12 — higiene de errores/clipboard.
13. S-13 — limpieza de config.
14. S-14 — `Cancel` con upper bound y ventana acotada (hecho).

## 11. Remediación post-auditoría externa

Una revisión estática externa (sobre el commit `cad3c98`) señaló que la pausa
bloqueaba cobros, que el saldo final podía depender de la empresa, que el NFT no
era único de forma global, que la cancelación podía sobrepagar sin avisar, que
las seeds locales quedaban en texto plano y que el repo canónico no era visible.
Se corrigió así:

- **Pausa:** se movió al `Mint` de `stream_nft`. Ahora frena aperturas y **nunca**
  bloquea `Claim`, `ClaimFinal` ni `Cancel`. Tests Aiken: `claim_works_while_paused`,
  `claim_final_works_while_paused`, `fail_mint_when_paused`.
- **Cierre final:** nuevo redeemer `ClaimFinal`. Al terminar, el trabajador cobra
  todo, quema el NFT y cierra sin depender de la empresa. Si el remanente no
  llega al mínimo de salida, su wallet cubre la diferencia y la recupera en el
  mismo pago.
- **Unicidad del NFT:** el datum y el recibo incluyen `seed_tx`/`seed_index`; la
  policy exige que ese UTxO sea input del mint. Un input solo se gasta una vez,
  así que no se pueden repetir recibos con los mismos términos.
- **Sobreprecio al cancelar:** la app muestra el monto exacto al trabajador y el
  extra por mínimo de salida antes de firmar (`cancelPayoutLovelace`).
- **Seeds:** las cuentas locales viven solo en `sessionStorage`; se eliminó la
  opción de persistirlas en `localStorage` y la app borra copias viejas.
- **CI:** nuevo job `on-chain` que corre `aiken check`, `aiken build` y verifica
  que `blueprint/plutus.json` coincida con la fuente.
- **Transparencia:** README con repo canónico y advertencia de privacidad; la app
  y la landing avisan que montos, fechas y direcciones son públicos.
- **Alcance:** el script cambió de dirección. Las streams de la versión anterior
  (`a26b7b40…`) no se migran ni se muestran en la app actual; para el demo hay que
  recrearlas. Esto es aceptable en preprod; para mainnet hace falta un plan de
  versionado.

Pendiente fuera de este repo: revisar RLS contra un Supabase real, pentest,
fuzzing, límites de tasa distribuidos y una auditoría externa formal.

## 12. Hallazgos secundarios del contrato (revisión post-S-14)

| ID   | Hallazgo                                                                              | Decisión y riesgo residual                                                                                                                                                                                                                                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S-15 | `stream_nft` no exige que el output con el NFT sea la dirección del script de stream. | **No se corrige ahora.** La policy y el script se referencian mutuamente (el policy ID parametriza el script y el script hash parametrizaría la policy), así que un chequeo directo es circular. No permite robar fondos: un NFT fuera del script no aparece en la app ni se puede gastar como stream. Fix futuro: registry/Settings con la address, o deploy en dos fases. |
| S-16 | No hay máximo de ventana de validez.                                                  | **Acotado en `Cancel`** a 30 min (la app usa 5). En `Claim`/`ClaimFinal` no es un riesgo de fondos: el trabajador firma, `Claim` usa el lower y la stream sigue abierta, y `ClaimFinal` paga `total - withdrawn`. Se deja sin tope para no cambiar la semántica de cobro.                                                                                                   |
| S-17 | Manejo de min-UTxO y outputs extra.                                                   | **Sin cambio.** El ledger rechaza outputs bajo el min-UTxO; el contrato exige el valor exacto de la continuación (`lovelace(next) = lovelace(spent) - delta`) y pagos mínimos al recipient/treasury. Los outputs extra son value-conserving: solo pueden donar fondos, no extraerlos.                                                                                       |
| S-18 | Unicidad del seed y del recibo.                                                       | **Ya cubierta.** El seed debe ser input del mint y un UTxO se gasta una vez; el asset name liga los campos inmutables + seed; la policy exige un único token name por transacción. No se encontró un camino para duplicar un recibo.                                                                                                                                        |

### S-19 — Pasaporte de ingresos (informativo)

**Estado: informativo, sin cambio de contrato.** El pasaporte no crea UTxOs ni
estado on-chain: es un JSON firmado con CIP-30 `signData` sobre datos que ya son
públicos. El verificador comprueba el vínculo con red/script/policy/pkh, valida
la firma y recalcula las métricas desde Cardano; un payload alterado falla la
firma y uno inflado falla la recomputación. No hay secretos nuevos: la wallet
firma datos, no claves.

Riesgo residual: el historial se lee de las últimas 100 tx del script; la firma
prueba la declaración, no la identidad legal; todavía no hay verificación
on-chain. El modo privado reduce el detalle compartido. Detalle y modelo de
amenaza en [`passport.md`](passport.md).

Estos puntos se revisaron explícitamente después del fix de S-14. No se
agregaron fixes grandes para no poner en riesgo el deadline; S-15 queda como
deuda documentada para mainnet.
