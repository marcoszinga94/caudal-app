# Caudal · app

Frontend del protocolo de **pagos por segundo** sobre Cardano preprod.

Este repositorio es una copia desplegable de `frontend/` del proyecto
principal: no incluye los validadores Aiken ni el CLI de off-chain, solo la app
y el blueprint compilado que necesita para derivar los scripts.

- Landing: `/`
- App: `/app` (login con wallet CIP-30, roles admin / empresa / trabajador)

## Deploy

Es una app Astro estática. Cualquier host sirve; la build queda en `dist/`.

| Host | Configuración |
|---|---|
| **Vercel** | Framework: Astro. Build: `npm run build`. Output: `dist`. |
| **Netlify** | Detecta `netlify.toml`. Build: `npm run build`. Publish: `dist`. |
| **Cloudflare Pages** | Build: `npm run build`. Output: `dist`. |
| **Cualquiera** | `npm ci && npm run build` y servir `dist/`. |

Variables de entorno a cargar en el panel del host (las mismas de
`.env.example`):

```
PUBLIC_PROVIDER=koios
PUBLIC_KOIOS_URL=/api/koios
PUBLIC_SETTINGS_POLICY_ID=...
PUBLIC_SETTINGS_TOKEN_NAME=settings
PUBLIC_SETTINGS_ADDRESS=addr_test1...
PUBLIC_TREASURY_ADDRESS=addr_test1...
PUBLIC_FEE_BPS=30
PUBLIC_ADMIN_ADDRESSES=addr_test1...
```

`PUBLIC_KOIOS_URL` apunta a un proxy mismo-origen (`/api/koios`): Koios público no manda
`Access-Control-Allow-Origin` en los GET, así que el navegador lo bloquea. Vercel lo
resuelve con `vercel.json` y Netlify con `netlify.toml`; en `astro dev` lo hace Vite.
En un host genérico hay que proxear ese path o apuntar la variable a la URL directa.

`PUBLIC_KOIOS_TOKEN` es opcional: sube el rate limit del provider público.

### Local

```bash
npm ci
npm run dev        # http://localhost:4321
npm run build
npm run typecheck
```

## El blueprint

`blueprint/plutus.json` es el CIP-57 compilado del validador `stream`. El
`prebuild` lo embebe en `src/lib/cardano/blueprint.generated.ts`, así la app
deriva la dirección del script sin leer archivos en runtime.

Si cambia el contrato, se regenera en el repo de contratos y se copia acá:

```bash
# en el proyecto principal
just build-on-chain
cp blueprint/plutus.json ../caudal-app/blueprint/plutus.json
```

## Qué es real

Todo lo que muestra la app sale de preprod: streams, saldos, datums y estado de
pausa. Las acciones firman con la wallet del usuario; el frontend no guarda
claves.

- Login: la wallet es la identidad. No hay usuario ni contraseña.
- Admin: la dirección está en `PUBLIC_ADMIN_ADDRESSES`.
- Empresa: cualquier wallet puede abrir streams.
- Trabajador: la wallet es destinataria de algún stream.

## Estructura

```
src/
├── components/AppShell.tsx   # login, roles y panel
├── layouts/Layout.astro
├── lib/
│   ├── app/                  # modelo, sesión/roles, store de streams
│   └── cardano/              # config, scripts, cadena y transacciones
├── pages/{index,app}.astro
└── styles/global.css
blueprint/plutus.json         # CIP-57 del validador stream
scripts/bundle-blueprint.mjs  # blueprint -> módulo TS
```
