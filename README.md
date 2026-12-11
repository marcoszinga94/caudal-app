# Caudal

**Pagos por segundo sobre Cardano preprod.** La empresa bloquea el monto de un
sueldo en un contrato, el saldo se devenga segundo a segundo y el trabajador
cobra cuando quiere. Si la empresa cancela, el trabajador recibe lo trabajado y
el resto vuelve.

- **Demo:** <https://caudalapp.vercel.app>
- **Landing:** `/` (español) y `/en` (inglés)
- **App:** `/app` (español) y `/en/app` (inglés)
- **Red:** Cardano **preprod** (la app no opera en mainnet)
- **Cambios post-auditoría:** [`CHANGELOG.md`](CHANGELOG.md)

> **Entrega oficial (app + contrato stream):**
> <https://github.com/marcoszinga94/caudal-app>. Incluye el frontend desplegado,
> los validadores Aiken del stream, el blueprint y los tests.
>
> **Scaffold cardano-init:** <https://github.com/isoale/Brigada_Hackathon_DevX>.
> Demuestra el uso de cardano-init, ContractsLibrary y devnet. **No** contiene el
> validador `stream` ni el frontend: esos viven en el repo de la app.
>
> El CI de `caudal-app` corre frontend y Aiken juntos. Ver
> [`docs/verification.md`](docs/verification.md) para reproducir typecheck,
> tests, build, E2E y `aiken check`.

> **Privacidad:** los montos, fechas y direcciones de las streams son públicos
> en Cardano. Caudal no ofrece privacidad de nómina; los alias locales no ocultan
> los vínculos on-chain.

## Qué hay en la app

- **Landing** con la explicación del protocolo, garantías, preguntas frecuentes
  y acceso a la app.
- **Login sin backend:** la identidad es una wallet CIP-30 en preprod. No hay
  usuario ni contraseña.
- **Uso elegido por wallet:** al entrar por primera vez se elige “Para pagar”
  (empresa) o “Para cobrar” (trabajador); la app muestra solo ese panel. El admin
  es exclusivo.
- **Empresa:** abre una stream indicando dirección del trabajador, monto y
  duración. Paga una comisión de plataforma del **0,75 %** al abrir; en streams
  de menos de 200 ADA la comisión se condona para no crear un output por debajo
  del mínimo.
- **Trabajador:** ve lo devengado y cobra cuando quiere; cada cobro deja el resto
  corriendo. Al terminar puede cobrar todo y cerrar sin depender de la empresa.
- **Admin:** panel del protocolo y dashboard con empresas, trabajadores e
  historial on-chain, más alias locales.
- **Cuentas de prueba:** por frase semilla, solo en `sessionStorage` (se borran al
  cerrar la pestaña). Las cuentas del vault opcional van cifradas en Supabase.
- **Pausa de emergencia:** el contrato lee el NFT de Settings al abrir streams;
  con el protocolo pausado no se abren streams nuevas, pero los cobros siguen
  funcionando.

## Stack

| Capa           | Tecnología                                                                           |
| -------------- | ------------------------------------------------------------------------------------ |
| Web            | Astro 7 + React 19 + Tailwind CSS 4                                                  |
| Cardano        | Mesh SDK 2 (`@meshsdk/core`, `@meshsdk/core-cst`)                                    |
| Contrato       | Aiken (blueprint CIP-57 embebido)                                                    |
| Provider       | Koios público vía proxy mismo-origen; Blockfrost/Demeter requieren proxy server-side |
| Vault opcional | Supabase Auth + Postgres con RLS; cifrado en el navegador                            |
| Tests          | Vitest 5 + Testing Library; Playwright 1.66                                          |
| Deploy         | Vercel (también Netlify o cualquier host estático)                                   |

## Quick start

Requisitos: **Node.js >= 22.23.4** y npm.

```bash
npm ci
cp .env.example .env      # completar los valores de preprod
npm run dev               # http://localhost:4321
```

El proyecto usa el modo background de Astro para el servidor de desarrollo:

```bash
npx astro dev --background
npx astro dev status
npx astro dev logs
npx astro dev stop
```

Verificación completa:

```bash
npm run typecheck
npm run test
npm run test:coverage
npm run test:e2e
npm run build
```

## Variables de entorno

Todas las variables `PUBLIC_*` se embeben en el bundle **en tiempo de build**.
Cambiarlas exige rebuild y redeploy. La tabla completa, los providers y el
proxy de Koios están en [`docs/operations.md`](docs/operations.md).

Resumen:

| Variable                     | Obligatoria       | Para qué                                                         |
| ---------------------------- | ----------------- | ---------------------------------------------------------------- |
| `PUBLIC_PROVIDER`            | No (`koios`)      | Solo `koios` en el cliente; otros providers requieren proxy      |
| `PUBLIC_KOIOS_URL`           | No (`/api/koios`) | Proxy mismo-origen a Koios                                       |
| `PUBLIC_SETTINGS_POLICY_ID`  | Sí                | Policy del NFT de Settings                                       |
| `PUBLIC_SETTINGS_TOKEN_NAME` | No (`settings`)   | Asset name **legible** del NFT; la app lo pasa a hex             |
| `PUBLIC_SETTINGS_ADDRESS`    | Recomendada       | Leer el flag de pausa                                            |
| `PUBLIC_TREASURY_ADDRESS`    | Sí                | Tesorería que cobra la comisión; parametriza la policy           |
| `PUBLIC_CREATE_FEE_BPS`      | No (`75`)         | Comisión al abrir, en bps (0–1000); cambia policy ID y dirección |
| `PUBLIC_ADMIN_ADDRESSES`     | No                | Direcciones con rol admin, separadas por coma                    |
| `PUBLIC_SUPABASE_URL`        | No                | Vault cifrado de cuentas                                         |
| `PUBLIC_SUPABASE_ANON_KEY`   | No                | Clave pública de Supabase                                        |

`PUBLIC_FEE_BPS` quedó **deprecada**: el contrato se deriva con `fee_bps = 0`
y la comisión la exige la policy del NFT de recibo al crear la stream.

## Scripts

| Comando                    | Qué hace                                                           |
| -------------------------- | ------------------------------------------------------------------ |
| `npm run dev`              | Astro dev en `http://localhost:4321`                               |
| `npm run build`            | Build estático en `dist/` (embebe el blueprint)                    |
| `npm run preview`          | Sirve el build local                                               |
| `npm run typecheck`        | `astro check`                                                      |
| `npm run audit`            | Auditoría de dependencias con allowlist de advisories Node-only    |
| `npm run test`             | Vitest, una pasada                                                 |
| `npm run test:watch`       | Vitest en watch                                                    |
| `npm run test:coverage`    | Vitest + cobertura V8                                              |
| `npm run test:e2e`         | Playwright (desktop + mobile)                                      |
| `npm run test:e2e:ui`      | Playwright UI                                                      |
| `npm run smoke:preprod`    | Smoke de solo lectura contra Preprod (Koios, Settings, streams)    |
| `npm run bundle-blueprint` | `blueprint/plutus.json` → `src/lib/cardano/blueprint.generated.ts` |

`predev` y `prebuild` ejecutan `bundle-blueprint` automáticamente.

## Documentación

- [`docs/README.md`](docs/README.md) — índice.
- [`docs/architecture.md`](docs/architecture.md) — sistema, módulos, roles,
  flujos, fee y seguridad.
- [`docs/user-guide.md`](docs/user-guide.md) — uso de la landing y de la app.
- [`docs/on-chain.md`](docs/on-chain.md) — validador, datum, Settings,
  direcciones y parámetros.
- [`docs/operations.md`](docs/operations.md) — setup, env, providers, Supabase,
  deploy y troubleshooting.
- [`docs/testing.md`](docs/testing.md) — estrategia de tests, cobertura y CI.
- [`docs/glossary.md`](docs/glossary.md) — glosario de términos.
- [`docs/security-audit.md`](docs/security-audit.md) — revisión de seguridad interna (no auditoría externa).
- [`docs/roadmap.md`](docs/roadmap.md) — lo que falta, con los fixes de
  seguridad ordenados por urgencia y sin fechas.

## Estado actual y límites

- Opera en **preprod por defecto**. Mainnet existe a nivel de configuración
  (`PUBLIC_NETWORK=mainnet` + `PUBLIC_MAINNET_ENABLED=true`), pero está bloqueada
  por defecto y no se considera lista para fondos reales hasta completar
  [`docs/mainnet-checklist.md`](docs/mainnet-checklist.md).
- La comisión de creación es **trustless**: la exige `stream_nft` al acuñar el
  NFT de recibo (firma del sender + fee + monto coherente). El mint rechaza
  tokens ajenos en el output para que no queden fondos atrapados.
- La dirección actual del script es `addr_test1wzpjkduv…` (hash `832b378c…`),
  con NFT policy `6a3fc04e…`, derivada del blueprint actual. Incluye seed único
  y `ClaimFinal`; si el contrato cambió y no se redesplegó, hay que desplegar
  `stream` y `stream_nft` antes de crear streams. Las streams de direcciones
  anteriores (`addr_test1wz3xk76…`, `addr_test1wzkp0…` y `addr_test1wq7g…`) no
  aparecen en la app.
- Cambiar la comisión o la tesorería cambia la policy ID y la dirección del
  script; hay que recrear las streams.
- El dashboard admin deriva empresas y trabajadores de las streams **activas**;
  el historial completo de cierres está en la solapa Actividad.
- Los alias del admin son locales a cada navegador.
- Koios público tiene rate limits; el proxy y el cliente reintentan con backoff.

## Repositorios

```text
caudal-app/                    # entrega oficial
├── on-chain/                  # validador stream + tests Aiken
├── blueprint/plutus.json      # CIP-57 que consume la app
├── src/                       # frontend Astro + React
└── docs/                      # arquitectura, operación y verificación

Brigada_Hackathon_DevX/        # scaffold cardano-init
├── on-chain/                  # giftcard de ejemplo (no incluye stream)
├── off-chain/                 # CLI de Settings y gift cards
└── devnet/                    # Yaci DevKit
```

El contrato `stream` y el frontend están en **caudal-app**. El scaffold
`Brigada_Hackathon_DevX` demuestra cardano-init, ContractsLibrary y devnet, pero
no contiene el validador `stream`; no lo presentes como la fuente del contrato.

Para cambiar el contrato: compilar y testear en `on-chain/` de este repo,
copiar `blueprint/plutus.json` y rebuild. Para cambiar la instancia de Settings:
usar el CLI de `off-chain/` del scaffold y actualizar las variables
`PUBLIC_SETTINGS_*`. Ver [`docs/operations.md`](docs/operations.md).

El CI de este repo corre **frontend + Aiken**: typecheck, tests, build, E2E y,
en el job `on-chain`, `aiken check` + `aiken build` + verificación de que
`blueprint/plutus.json` coincide con la fuente. Para reproducirlo localmente:

```bash
npm ci
npm test
npm run test:e2e
cd on-chain && aiken check
```
