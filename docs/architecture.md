# Arquitectura

## 1. Resumen

Caudal es una app **estática** (Astro + React) que habla directo con Cardano
preprod. No hay backend de negocio: el único endpoint server-side es el proxy de
Koios. Las lecturas van al provider, las escrituras las firma la wallet del
usuario y el estado de negocio vive en el contrato y en los datums.

```text
┌────────────────────────────── Navegador ──────────────────────────────┐
│  /              Landing Astro                                         │
│  /app           AppShell (React, client:only)                          │
│                 ├─ session.ts        CIP-30 / MeshWallet local         │
│                 ├─ useStreams.ts     lectura, create, claim, cancel    │
│                 ├─ useCloudVault.ts  Supabase opcional                 │
│                 ├─ useProtocolActivity.ts  historial on-chain          │
│                 └─ AdminDashboard.tsx  empresas, trabajadores, logs    │
└───────────────┬───────────────────────────────┬───────────────────────┘
                │ Mesh TxBuilder                │ IFetcher / ISubmitter
                │ (arma la tx)                  │ (Koios proxy)
                ▼                               ▼
        ┌───────────────┐               ┌────────────────────┐
        │ Wallet CIP-30 │  firma         │ Cardano preprod    │
        │ (Lace/Eternl) │───────────────▶│ Stream script      │
        └───────────────┘               │ Settings script    │
                                        │ Tesorería          │
                                        └────────────────────┘
                │
                │ (opcional)
                ▼
        ┌────────────────┐
        │ Supabase       │  auth + vaults/vault_accounts (ciphertext)
        └────────────────┘
```

## 2. Componentes

| Ruta                                     | Rol                                                                  |
| ---------------------------------------- | -------------------------------------------------------------------- |
| `src/pages/index.astro`                  | Landing: hero, pasos, garantías, FAQ, CTA.                           |
| `src/pages/app.astro`                    | Monta `AppShell` con `client:only="react"`.                          |
| `src/components/AppShell.tsx`            | Login, roles, formularios, tarjetas, panel admin.                    |
| `src/components/AdminDashboard.tsx`      | Empresas, trabajadores, actividad y alias.                           |
| `src/components/PasswordPage.tsx`        | Recuperar, definir y cambiar contraseña.                             |
| `src/pages/*-password.astro`             | Rutas en español/inglés de las páginas de contraseña.                |
| `src/lib/app/session.ts`                 | CIP-30, cuentas locales, roles.                                      |
| `src/lib/app/useStreams.ts`              | Store de streams y operaciones.                                      |
| `src/lib/app/model.ts`                   | Lovelace, ADA, devengado, fee, formato.                              |
| `src/lib/app/errors.ts`                  | Traducción de errores a mensajes accionables.                        |
| `src/lib/app/recipients.ts`              | Resolución de la dirección de pago del trabajador.                   |
| `src/lib/app/cloud.ts`                   | Vault cifrado en Supabase.                                           |
| `src/lib/app/vault-crypto.ts`            | Argon2id + AES-256-GCM.                                              |
| `src/lib/app/admin.ts`                   | Agrupación de empresas/trabajadores y alias.                         |
| `src/lib/app/csv.ts`                     | Exportación CSV de empresas, trabajadores y actividad.               |
| `src/lib/app/useProtocolActivity.ts`     | Carga perezosa del historial.                                        |
| `src/lib/passport/*`                     | Pasaporte: tipos, canonicalización, métricas, firma y verificación.  |
| `src/lib/cardano/payroll.ts`             | Reconstrucción del historial de nómina y métricas del pasaporte.     |
| `src/lib/app/usePayrollPassport.ts`      | Estado del pasaporte en el panel del trabajador.                     |
| `src/lib/app/team.ts`                    | Equipo unificado: modelo, storage, migración, merge y totales.       |
| `src/lib/app/team-csv.ts`                | Parser/validador del CSV/TSV del equipo y exportación.               |
| `src/components/TeamPanel.tsx`           | Panel único de equipo: importar, editar, listar y usar miembros.     |
| `src/components/CompanyOverview.tsx`     | KPIs del dashboard de empresa.                                       |
| `src/components/PayrollPassport.tsx`     | Tarjeta para firmar, copiar y descargar el pasaporte.                |
| `src/components/PassportVerifier.tsx`    | Verificador público de firma, vínculo y recomputación on-chain.      |
| `src/pages/passport.astro`               | Página pública del verificador (es/en).                              |
| `src/lib/cardano/config.ts`              | Env, red, provider, tesorería, comisión.                             |
| `src/lib/cardano/chain.ts`               | Provider, lectura de UTxOs, datums y pausa.                          |
| `src/lib/cardano/scripts.ts`             | Derivación de la policy del NFT y del script de stream.              |
| `src/lib/cardano/tx.ts`                  | Construcción de create (mint), claim (preserva NFT) y cancel (burn). |
| `src/lib/cardano/activity.ts`            | Clasificación de transacciones del script.                           |
| `src/lib/cardano/blueprint.generated.ts` | Blueprint CIP-57 embebido en build.                                  |
| `api/koios/[...path].ts`                 | Función de Vercel para el proxy de Koios.                            |
| `public/manifest.webmanifest`            | Manifest PWA e iconos.                                               |
| `public/sw.js`                           | Service worker: shell offline y cache de assets.                     |
| `src/lib/api/koiosProxy.ts`              | Allowlist, métodos, reenvío y 429.                                   |
| `src/lib/api/rateLimit.ts`               | Ventana fija en memoria por IP.                                      |
| `src/test/fixtures.ts`                   | Direcciones, protocolo, streams y UTxOs de test.                     |

## 3. Roles y sesión

No hay registro ni backend de identidad. La sesión sale de la wallet:

| Rol          | Regla                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `empresa`    | La wallet eligió “Para pagar” en el onboarding.                                                                                     |
| `trabajador` | La wallet eligió “Para cobrar” en el onboarding.                                                                                    |
| `admin`      | La payment key hash o la stake key hash está en `PUBLIC_ADMIN_ADDRESSES`. El rol es exclusivo: no se mezcla con empresa/trabajador. |

Onboarding y precedencia:

1. Al entrar con una wallet que no es admin, si no hay un uso guardado, la UI
   pregunta **Para pagar** (empresa) o **Para cobrar** (trabajador).
2. La elección se guarda en `localStorage` (`caudal:role:<pkh>`) y define el
   **único** panel visible. **Cambiar uso** repite la pregunta.
3. El admin no elige: siempre ve solo **Admin**.
4. `rolesFor` sigue disponible para derivar admin/trabajador desde la cadena,
   pero la UI usa el uso elegido: la detección on-chain ya no decide el panel.

Consecuencias:

- Solo se muestra un panel por wallet, nunca los dos.
- Sin streams en la cadena no hay ambigüedad: manda la elección explícita.
- La elección persiste entre sesiones y se puede cambiar desde **Cambiar uso**.

### Login

- **CIP-30:** `BrowserWallet.enable(name)`, se exige `networkId === 0`. Se usa
  `getChangeAddress()` como identidad.
- **Cuentas de prueba:** frase semilla de 12+ palabras; `MeshWallet` deriva una
  wallet de preprod. Se guardan solo en `sessionStorage` (texto plano, se borran
  al cerrar la pestaña); las del vault opcional van cifradas en Supabase.
- Al conectar se limpia el estado de streams y se vuelve a leer la cadena.

## 4. Modelo de datos

### On-chain

- **Stream:** UTxO en la dirección del script con datum inline
  `Constr 0 [sender, recipient, total, start, end, withdrawn, seed_tx, seed_index]`.
  El seed identifica el UTxO consumido al crear y hace único el recibo NFT.
- **Settings:** UTxO con NFT y datum
  `Constr 0 [ProtocolSettings { pause_protocol }]`.
- **Tesorería:** dirección de pago que recibe la comisión de creación.

### Off-chain (navegador)

- `useStreams`: `streams`, `loading`, `loaded`, `pending`, `error`,
  `errorDetail`, `progress`, `paused`, `scriptAddress`, `missing`.
- `useCloudVault`: sesión de Supabase, cuentas descifradas, estado
  `disabled | signedOut | locked | unlocked`.
- `useProtocolActivity`: eventos, loading, error, paginación.
- `sessionStorage`:
  - `caudal:test-accounts` — cuentas de prueba en texto plano; se borran al
    cerrar la pestaña y la app limpia cualquier copia vieja de `localStorage`.
- `localStorage`:
  - `caudal:role:<pkh>` — uso elegido (empresa/trabajador).
  - `caudal:recipient:<pkh>` — dirección usada al crear una stream.
  - `caudal:aliases` — nombres locales de empresas/trabajadores.
  - `caudal:team` — equipo unificado (nómina + contactos) de la empresa.
    Migra una vez desde `caudal:roster` y `caudal:contacts`.

## 5. Flujos

### 5.1 Lectura inicial

1. `AppShell` monta; `useStreams(session)` se dispara al conectar.
2. `scriptAddress` se deriva del blueprint + parámetros (`streamScript()`).
3. En paralelo:
   - `fetchStreams(scriptAddress, nftPolicyId)` → `fetchAddressUTxOs` →
     decodifica datums y descarta los UTxOs sin el NFT de recibo.
   - `fetchPaused()` → busca el UTxO de Settings por policy + token y lee el
     flag.
4. Se arma `ViewStream[]` con `id = txHash#index`, y se calculan roles.
5. Recién cuando `loaded` es `true` la UI muestra el panel del rol.

### 5.2 Crear una stream

1. La empresa ingresa dirección del trabajador, monto (mín. 10 ADA) y duración
   (1–365 días).
2. Se valida la dirección y se extrae su `pubKeyHash`.
3. `createStreamParts` calcula el recibo (hash de los campos inmutables) y arma:
   - `mint` del NFT de recibo con la policy `stream_nft`;
   - output al script con `total` ADA + el NFT y datum inline (`withdrawn: 0`);
   - output a tesorería con la comisión, si supera el mínimo.
4. `createStreamTx` construye la tx con la wallet como payer.
5. La UI firma, envía, limpia la caché del provider y refresca.

La creación es **trustless**: `stream_nft` exige firma del sender, monto
coherente, `withdrawn = 0` y comisión. Un mint sin esos requisitos falla.

### 5.3 Cobrar

1. El trabajador ve `claimable = accrued(now) - withdrawn`.
2. `claimStreamParts` exige:
   - `owed > 0`;
   - que la continuación quede con al menos `1,5 ADA`;
   - que el pago al trabajador sea de al menos `1,5 ADA`.
3. Arma:
   - validez `[now - 60 s, +15 min]` alineada al slot;
   - guard del `recipient` como required signer;
   - spend del UTxO con redeemer `Constr 0 []` y ExUnits fijos;
   - output al trabajador por `owed`;
   - continuación al script con `withdrawn = accrued`, el resto del valor y el
     mismo NFT de recibo;
   - reference input del UTxO de Settings.
4. `prepareWallet` asegura colateral (ver 5.6), la UI firma y envía.
5. Se limpia la caché y se refresca.

El fee on-chain de esta versión es **0**: el trabajador recibe el 100 % de lo
devengado.

### 5.4 Cancelar

1. La empresa cancela desde la tarjeta de la stream.
2. `cancelStreamParts` exige la firma del `sender`, gasta el UTxO con redeemer
   `Constr 1 []`, quema el NFT de recibo, paga lo devengado al trabajador y
   **no deja continuación**.
3. El sobrante vuelve a la empresa como cambio de la transacción.
4. Si lo devengado es menor a `1,5 ADA`, el pago se eleva a ese mínimo (el
   contrato acepta pagar de más al trabajador).

### 5.5 Pausa

- `fetchPaused()` lee el flag del datum de Settings.
- El panel admin muestra `activo`, `pausado` o `desconocida`.
- La pausa se cambia desde el panel admin: la wallet autorizada propone y, tras
  la ventana de seguridad, aplica el cambio on-chain.
- La pausa se consulta al acuñar (`Mint`): con pausa activa no se abren streams
  nuevas.
- Los cobros (`Claim`/`ClaimFinal`) y las cancelaciones **no** consultan la
  pausa: el trabajador siempre puede retirar lo devengado.

### 5.6 Colateral automático

Un gasto de script necesita un UTxO para colateral y otro para el fee. Si la
wallet tiene un solo UTxO (o ninguno ADA-only de >= 5 ADA):

1. Se exige un total de ~8 ADA.
2. Se envía 5 ADA a la propia dirección y se espera inclusión.
3. Se relee la wallet; si hay dos UTxOs con colateral, se sigue.
4. Si no, se muestra “No pudimos preparar la wallet todavía”.

### 5.7 Entrega ambigua

Mesh puede reportar `the ledger refused the transaction` aunque la tx haya
entrado. `useStreams` consulta la cadena en 0, 2,5 y 5 segundos; si el set de
UTxOs cambió, se considera exitosa y no se muestra error.

### 5.8 Resolución de la dirección del trabajador

El datum guarda solo el `pubKeyHash`. Para pagar hay que resolver una dirección:

1. La dirección recordada al crear la stream (`caudal:recipient:<pkh>`).
2. Una dirección con UTxOs de ese credential (`/credential_utxos` de Koios).
3. Una dirección enterprise derivada del pkh (`serializeAddress`).

La última siempre es válida, aunque no tenga stake key.

### 5.9 Dashboard admin

- Para el rol admin es la única vista: no se renderizan los paneles de empresa
  ni de trabajador, ni las tarjetas de stream.
- **Resumen:** ocho tarjetas con empresas, trabajadores, streams activas, pausa,
  bloqueado, a cobrar, cobrado y comisión de creación.
- **Protocolo:** comisión al abrir, tesorería y dirección del script con copia.
- **Empresas:** agrupa las streams visibles por `sender`; cuenta streams,
  activas, trabajadores, total, cobrado y rango de fechas.
- **Trabajadores por empresa:** agrupa por `recipient` dentro de cada empresa.
- **Actividad:** lee `address_txs` de la dirección del script y, por cada tx,
  `tx_info` con outputs. Filtra aperturas/cobros por el NFT de recibo; para los
  cierres lee la entrada gastada con `tx_utxos`. Clasifica:
  - output al script con `withdrawn = 0` → **Apertura**;
  - output al script con `withdrawn > 0` → **Cobro**;
  - sin output al script → **Cierre** (con empresa/trabajador del input).
- **Alias:** `caudal:aliases` en `localStorage`; se aplican por PKH en todas las
  vistas.
- La actividad se carga solo al abrir la solapa; páginas de 25, máximo 100.

### 5.10 Pasaporte de ingresos

1. El trabajador abre el panel; `usePayrollPassport` lee streams activas y
   actividad del script en una **foto temporal** (`snapshotAt`).
2. `buildPayrollHistory` reconstruye las streams del `recipient` y calcula
   devengado, cobrado, disponible, contratado y empleadores.
3. La wallet firma el JSON canónico con `signData` (CIP-30/CIP-8). La firma no
   es una transacción: no mueve fondos.
4. El envelope se copia o descarga. **Modo privado** omite el detalle por stream
   y la lista de empleadores.
5. En `/passport`, `PassportVerifier` comprueba red/script/policy/pkh, verifica
   la firma y relee la cadena en `snapshotAt` para comparar las métricas.
6. El CLI `just passport-verify` hace la verificación de firma y vínculo sin
   wallet ni red.

El pasaporte es de solo lectura sobre el contrato: no crea UTxOs, no cambia el
hash ni la dirección y no afecta las streams existentes. Detalle en
[`passport.md`](passport.md).

### 5.11 Equipo unificado y dashboard

1. La empresa sube un CSV/TSV o pega datos desde Excel/Sheets en la tarjeta
   **Equipo**.
2. `parseTeamCsv` autodetecta el delimitador (coma, punto y coma o tabulación)
   y valida cabecera, dirección de la red, monto, días, duplicados y límite de
   500 filas. `account` es opcional.
3. La UI muestra una vista previa; al confirmar, `mergeTeam` o el reemplazo
   actualizan `caudal:team` en `localStorage`.
4. El panel permite agregar/editar/eliminar miembros y muestra el estado de sus
   streams y el disponible para cobrar.
5. El dashboard superior (`CompanyOverview`) calcula equipo, nómina mensual,
   streams activas, bloqueado, devengado, pagado, cobertura y próximo cierre.
6. **Usar** precarga el formulario de creación; la creación sigue siendo manual:
   no hay pagos automáticos.
7. `listTeam` migra una vez desde `caudal:roster` y `caudal:contacts`; las claves
   viejas se borran solo después de guardar el equipo nuevo.

Detalle en [`team.md`](team.md).

## 6. Fee de plataforma

| Concepto         | Valor                                       |
| ---------------- | ------------------------------------------- |
| Comisión         | **75 bps = 0,75 %**                         |
| Momento          | Al abrir la stream                          |
| Quién la paga    | La empresa, además del monto bloqueado      |
| Destino          | `PUBLIC_TREASURY_ADDRESS`                   |
| Mínimo de output | 1,5 ADA                                     |
| Fee por cobro    | **0** (contrato derivado con `fee_bps = 0`) |
| Enforcement      | Policy `stream_nft` (trustless)             |

Ejemplos:

- 600 ADA → 4,50 ADA de comisión.
- 200 ADA → 1,50 ADA (justo el mínimo).
- 100 ADA → 0,75 ADA, por debajo del mínimo: **se condona**.

La comisión la exige `stream_nft` al acuñar el NFT de recibo. La app arma la
transacción, pero si omite el fee, el NFT o la firma del sender, la policy
rechaza el mint. Cambiar `PUBLIC_CREATE_FEE_BPS` o la tesorería cambia la policy
ID y la dirección del stream, así que exige recrear las streams.

## 7. Manejo de errores y estado

- `UserFacingError` pasa el mensaje tal cual.
- `friendlyError` traduce errores de red, rate limit, min-UTxO, script, ledger,
  fondos, colateral, wallet vacía, timeout, Supabase y rechazo de firma.
- Los errores de operaciones guardan además un `errorDetail` técnico visible en
  “Detalle técnico”.
- Los errores de login se muestran como alerta.
- `progress` muestra “Preparando wallet…”, “Firmando…”, “Enviando…”.

## 8. Seguridad y confianza

- **No hay backend propio** ni base de datos de negocio. Todo el estado
  relevante es on-chain y público.
- **Claves:** la app nunca pide ni guarda la frase de una wallet real. Las
  cuentas de prueba son para preprod; viven solo en `sessionStorage` y se borran
  al cerrar la pestaña. En la nube van cifradas.
- **Vault:** Argon2id (3 iteraciones, 64 MiB, 1 lane, clave de 32 bytes) +
  AES-256-GCM; salt de 16 bytes por vault, IV de 12 bytes por registro. La
  passphrase nunca sale del navegador. RLS por `auth.uid() = user_id`.
- **Settings:** el admin autorizado firma `propose` y `apply` con
  `PUBLIC_SETTINGS_AUTH_KEY_HASH`; el cambio queda pendiente hasta `applyAfter`.
- **Alias:** locales por defecto; los compartidos viven en `public.aliases` con
  RLS y no contienen secretos.
- **Proxy Koios:** allowlist de endpoints, solo GET/POST, 120 req/min, 40 cada
  10 s y 10 envíos/min por IP. El WAF aplica 120/min por IP; el burst y los
  envíos se limitan en la función.
- **Lecturas:** `fetchWithRetry` con backoff/`Retry-After`; la actividad usa
  concurrencia 4 y el proxy cachea `tip`/`epoch_params`/`block_info` con TTLs
  cortos. `submittx` no se reintenta.
- **CSP:** Astro genera hashes SHA-256 en un `<meta>`; `script-src` y
  `style-src` no usan `'unsafe-inline'`. No hay atributos `style` inline: los
  anchos dinámicos se aplican por CSSOM.
- **Red:** `PUBLIC_NETWORK` (preprod default/mainnet) y `PUBLIC_MAINNET_ENABLED`;
  `networkId`, slot config y upstream del proxy se derivan de la red. Mainnet
  queda bloqueada por defecto y las direcciones de otra red se rechazan.
- **Admin:** `PUBLIC_ADMIN_ADDRESSES` es configuración pública; el panel muestra
  datos on-chain que ya son públicos.
- **Mainnet:** bloqueada por defecto. Con `PUBLIC_MAINNET_ENABLED=true` la app
  usa `networkId = 1` y solo acepta wallets de mainnet; sin el flag, una wallet
  mainnet se rechaza.
- La auditoría interna y el orden de remediación están en
  [`security-audit.md`](security-audit.md) y [`roadmap.md`](roadmap.md).

## 9. Decisiones y límites

- La comisión se movió de “0,30 % por cobro con mínimo de 1,5 ADA” a “0,75 % al
  crear”, y ahora la exige la policy del NFT de recibo.
- El script actual es `8cce57fa…` / `addr_test1wzxvu4l6…`, con NFT policy
  `6a3fc04e…`. La versión anterior (`832b378c…` / `addr_test1wzpjkduv…`) es la
  previa al fix de `Cancel` (S-14); las 2 streams que quedan allí se cobran con
  la versión previa o se recrean. La versión anterior a esa (`a26b7b40…` /
  `addr_test1wz3xk76…`) no tenía seed ni `ClaimFinal`; la previa a esa
  (`ac17b162…` / `addr_test1wzkp0…`) tenía la comisión app-enforced y no usaba
  NFT.
- El dashboard de empresas/trabajadores usa las streams **activas**; un cierre
  desaparece de esa vista pero queda en Actividad.
- **Privacidad:** montos, fechas y direcciones son públicos en Cardano. Los
  alias/equipo locales no ocultan los vínculos on-chain.
- Los cierres leen la entrada gastada con `tx_utxos` para mostrar
  empresa/trabajador; si Koios no la devuelve, se muestran con los datos
  disponibles.
- Los alias son locales al navegador, no globales.
- No hay notificaciones, exportación CSV ni indexer propio.
