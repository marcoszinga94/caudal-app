# Roadmap

Sin fechas. La sección de seguridad está ordenada **de más urgente a menos**;
el resto se ordena por prioridad e impacto.

Cada ítem describe el problema, el resultado esperado y, cuando aplica, la
dependencia principal. La auditoría completa está en
[`security-audit.md`](security-audit.md).

### Estado de avance

| Fix  | Estado    |
| ---- | --------- |
| S-01 | **Hecho** |
| S-02 | **Hecho** |
| S-03 | **Hecho** |
| S-04 | **Hecho** |
| S-05 | **Hecho** |
| S-06 | **Hecho** |
| S-07 | **Hecho** |
| S-08 | **Hecho** |
| S-09 | **Hecho** |
| S-10 | **Hecho** |
| S-11 | **Hecho** |
| S-12 | **Hecho** |
| S-13 | **Hecho** |

## Seguridad — orden de urgencia

### 1. S-03 · Autenticar la creación y cobrar la comisión on-chain

**Severidad:** Alta · **Esfuerzo:** L · **Estado:** Hecho.

Implementado con la opción A del
[`ADR 0001`](adr/0001-trustless-creation-fee.md): `stream_nft` emite un NFT de
recibo y exige firma del sender, monto coherente y comisión; `stream` exige el
NFT, lo preserva al cobrar y lo quema al cancelar. El script actual es
`8cce57fa…` / `addr_test1wzxvu4l6…`, con policy `6a3fc04e…`; incluye seed único,
`ClaimFinal` y la cancelación con upper bound (S-14).

**Aceptación:** una apertura sin comisión falla on-chain; una stream con sender
no autorizado no se crea; la comisión del dashboard coincide con la tesorería.
**Cumplido en contrato y app.**

### 2. S-01 · Sacar claves de provider del bundle

**Severidad:** Alta (condicional) · **Esfuerzo:** M · **Estado:** Hecho.

Se removió Blockfrost/Demeter del cliente: `getProvider` rechaza providers que no
sean `koios`, `config` ya no lee las keys y `.env.example` no las incluye. Para
usar esos providers hay que agregar un proxy server-side con la key como
secreto.

**Aceptación:** un build con Blockfrost/Demeter no contiene la key; el proxy
funciona; `.env.example` advierte que `PUBLIC_*` es público. **Cumplido.**

### 3. S-02 · Cerrar el proxy Koios

**Severidad:** Alta · **Esfuerzo:** M · **Estado:** Hecho.

`/api/koios/*` lo atiende una función (`api/koios/[...path].ts`) con allowlist,
solo GET/POST y rate limit de 120 req/min, 40 cada 10 s y 10 envíos/min
por IP; el exceso devuelve 429. El WAF tiene una regla activa de 120/min por IP
sobre `/api/koios/`; Hobby permite una sola regla, por eso el burst y los envíos
se aplican en la función.

**Aceptación:** endpoints fuera de la allowlist devuelven 404/405; hay límite de
requests; la app sigue funcionando. **Cumplido.**

### 4. S-04 · Endurecer CI

**Severidad:** Alta/Media · **Esfuerzo:** S · **Depende de:** GitHub.

Agregar `permissions: contents: read`, `persist-credentials: false`, acciones
pineadas por SHA, evaluar `npm ci --ignore-scripts`, `npm audit --omit=dev` con
allowlist, Dependabot/Renovate y branch protection.

**Aceptación:** workflow con permisos mínimos, sin credenciales persistidas,
acciones pinneadas y gate de auditoría.

### 5. S-05 · Proteger seeds y passphrases

**Severidad:** Alta/Media · **Esfuerzo:** M · **Estado:** Hecho.

Se exige 12+ caracteres al crear un vault; el formulario exige confirmar que es
una cuenta de prueba. Las cuentas locales viven solo en **sessionStorage** y se
borran al cerrar la pestaña; no se persisten en `localStorage`.

**Aceptación:** passphrase débil rechazada; cuentas locales cifradas o efímeras;
confirmación explícita; advertencia visible. **Cumplido.**

### 6. S-06 · CSP y headers de seguridad

**Severidad:** Media · **Esfuerzo:** M · **Estado:** Hecho.

Astro genera CSP con hashes SHA-256 por página; `script-src` y `style-src` no
usan `'unsafe-inline'` y no hay `style-src-attr`. Los delays y anchos dinámicos
usan `data-*`, clases y CSSOM. El header queda con `frame-ancestors 'none'`
(ignorado en `<meta>`).

**Aceptación:** headers presentes, sin violaciones de CSP en landing/app/admin,
wallet y Supabase funcionando. **Cumplido:** probado en preview con Mesh/WASM.

### 7. S-07 · Endurecer Supabase

**Severidad:** Media · **Esfuerzo:** S/M · **Estado:** Hecho.

PKCE activo, redirects exactos documentados y labels cifrados dentro del
payload. La columna plana queda en `"Cuenta"`; las filas legacy se re-cifran al
desbloquear.

**Aceptación:** PKCE activo; redirects exactos; labels cifrados o ausentes;
login probado en producción. **Cumplido.**

### 8. S-08 · Dependencias y auditoría continua

**Severidad:** Media · **Esfuerzo:** M · **Estado:** Hecho.

`overrides` fija `undici@6.29.2` bajo `@connectrpc/connect-node` y
`css-select@7.0.0` / `css-what@8.1.0` bajo `svgo`. `npm audit`: **0 high, 0
moderate, 4 low** (polyfills de Mesh). El gate falla ante cualquier
high/critical nuevo. Queda como hardening reemplazar `crypto-browserify` por
WebCrypto.

**Aceptación:** CI falla ante advisories nuevos no exceptuados; dependencias
actualizadas y testeadas. **Cumplido.**

### 9. S-09 · Validar dashboard y comisión real

**Severidad:** Media · **Esfuerzo:** M · **Estado:** Hecho.

`fetchStreams` filtra UTxOs sin NFT; la actividad filtra aperturas/cobros y lee
la entrada gastada de los cierres vía `tx_utxos` para mostrar empresa/trabajador.
La comisión del resumen es una estimación que coincide con la policy actual.

**Aceptación:** UTxOs inválidos no se muestran como streams; la comisión coincide
con tesorería o está marcada como estimada. **Cumplido.**

### 10. S-10 · Límites de monto y fee

**Severidad:** Media/Baja · **Esfuerzo:** S · **Estado:** Hecho.

El formulario, el store y `createStreamParts` validan monto seguro
(10 ADA–1.000.000.000 ADA) y duración 1–365. `PUBLIC_CREATE_FEE_BPS` se rechaza
si supera 1.000 bps (10 %).

**Aceptación:** montos y fee fuera de rango se rechazan con mensaje claro; tests
de precisión. **Cumplido.**

### 11. S-11 · Blueprint bundling seguro

**Severidad:** Baja · **Esfuerzo:** S · **Estado:** Hecho.

`bundle-blueprint.mjs` valida que el JSON tenga validadores y emite
`JSON.parse("<json>")`; un blueprint inválido falla el build. Queda como
hardening comparar el blueprint con el repo de contratos en CI.

**Aceptación:** un blueprint inválido falla el build; no hay interpolación cruda.

### 12. S-12 · Higiene de errores y clipboard

**Severidad:** Baja · **Esfuerzo:** S · **Estado:** Hecho.

El “Detalle técnico” se capa a 4.000 caracteres, `console.error` quedó gateado a
`import.meta.env.DEV` y el copiado de la dirección del script muestra “No se pudo
copiar” si el clipboard falla.

**Aceptación:** el detalle no incluye datos sensibles; el copiado muestra error
si falla. **Cumplido.**

### 13. S-13 · Limpieza de configuración

**Severidad:** Info · **Esfuerzo:** S · **Estado:** Hecho.

Se eliminaron `config.koiosToken` y `feeFor`; `PUBLIC_KOIOS_TOKEN` ya no se lee.
`PUBLIC_FEE_BPS` queda documentada como deprecada para entornos viejos, pero el
código no la usa.

**Aceptación:** sin variables inertes; documentación y código coinciden.
**Cumplido.**

### 14. S-14 · `Cancel` con lower bound forjado

**Severidad:** Alta · **Esfuerzo:** S · **Estado:** Hecho.

`Cancel` liquidaba con el lower bound de la validez. Una empresa podía firmar
con `lower = start` y `upper = ahora`, pagar 0 y recuperar todo. Ahora liquida
con el upper bound finito y exige `upper - lower <= 30 min`; la app usa 5 min.
Tests Aiken y un caso E2E forjado cubren el escenario.

**Aceptación:** una cancelación no puede pagar menos de lo devengado al tiempo
real de la cadena; Claim/ClaimFinal/pausa siguen verdes. **Cumplido.**

## P0 — Confianza y correctitud

### Cierre limpio del stream

**Problema:** si el remanente o el pago quedan por debajo de 1,5 ADA, el cobro
final se bloquea y el polvo queda en el script hasta una cancelación.

**Resultado esperado:** un cobro final o `Close` que vacíe el stream sin dejar
fondos atrapados, respetando min-UTxO.

**Estado: Hecho.** `ClaimFinal` permite al trabajador cobrar todo y cerrar al
terminar. Si el remanente no llega al mínimo, su wallet cubre la diferencia y la
recupera en el mismo pago.

### Cierres con empresa y trabajador en Actividad

**Problema:** en un cierre no hay output al script; el datum está en la entrada
gastada y la fila muestra “—”.

**Resultado esperado:** la actividad muestra empresa, trabajador y montos también
en cancelaciones.

**Opciones:** leer la entrada gastada (`tx_utxos`/CBOR), indexar eventos o
guardar un log propio.

### Mainnet readiness

**Estado: Parcial (groundwork).** `PUBLIC_NETWORK`/`PUBLIC_MAINNET_ENABLED`,
`networkId`/slot config, guardas de direcciones y cuentas locales, proxy
mainnet/preprod y checklist en [`mainnet-checklist.md`](mainnet-checklist.md).
**Falta** desplegar Settings/params en mainnet y probar una stream real.

**Problema original:** la red estaba fijada en preprod (`NETWORK`,
`networkId = 0`, direcciones y provider).

**Depende de:** parámetros y Settings desplegados en mainnet.

### Registro global de empresas y alias

**Estado: Parcial.** Los alias se comparten en Supabase (`aliases`, RLS por
usuario) con sincronización opt-in desde el panel admin; local sigue como
fallback. Empresas/trabajadores se siguen derivando de las streams. Faltan
perfiles persistentes aunque no haya streams.

**Resultado esperado:** perfiles/alias compartidos entre admins y persistentes
aunque la stream se cierre.

### Resiliencia de lecturas

**Estado: Hecho.** `fetchWithRetry` aplica backoff exponencial + jitter y respeta
`Retry-After` en `activity.ts`, `recipients.ts` y el proxy. La actividad consulta
hasta 4 txs en paralelo. El proxy cachea `tip` 1 s, `epoch_params` 60 s y
`block_info` 10 s; `submittx` no se reintenta. Batching no aplica: cada tx/UTxO
es una consulta distinta.

**Problema original:** Koios público tiene rate limits; no había retries con
backoff, batching ni cache más agresiva.

## P1 — Producto

### Pausa y Settings desde la app

**Estado: Hecho.** `@contracts-library/meshjs` + `src/lib/cardano/settings.ts`
permiten leer, proponer y aplicar el flag de pausa desde el panel admin, con
estado pendiente, `applyAfter`, auth key y envs de deployment
(`PUBLIC_SETTINGS_SEED_*`).

### Notificaciones

Avisos por email o push cuando:

- el trabajador tiene saldo disponible;
- una stream está por terminar;
- la empresa cancela;
- se pausa/reanuda el protocolo.

**Depende de:** backend o servicio de notificaciones.

### Exportación y reportes

**Estado: Parcial.** CSV de empresas, trabajadores y actividad desde el panel
admin (client-side, sin backend). Faltan resumen de comisiones por período y la
vista “cuánto pagué / cuánto cobré”.

### Ciclo de vida de la stream

- Cobro final sin polvo (ver “Cierre limpio del stream”).
- Cancelación parcial o cambio de beneficiario (requiere contrato).
- Streams con hitos o schedules no lineales.
- Múltiples trabajadores por stream.

### Multiactivo / stablecoins

El contrato solo custodia ADA. Soportar USDCx u otros tokens requiere cambiar
la regla de política, el fee y los cálculos de valor.

### Accesibilidad, mobile y PWA

**Estado: Hecho (automatizado).** PWA instalable, i18n es/en y axe A/AA sin
violaciones critical/serious en landing/app, desktop y mobile. Se ajustaron
contrastes. Falta prueba manual en dispositivos reales y auditar el dashboard
admin con datos.

### UX de wallet

- Detectar cambio de cuenta/red sin recargar.
- Soporte de hardware wallets.
- Extensiones CIP-30 y reconexión.
- Manejo de colateral más guiado.

### Metadata y nombres on-chain

Empresa/trabajador con nombre legible sin depender de un alias local. Evaluar
CIP-68 o un registro firmado.

## P2 — Deuda técnica y calidad

### Lint y formato

**Estado: Parcial.** Prettier + `prettier-plugin-astro`, `.prettierrc`,
`.prettierignore`, scripts `format`/`format:check` y paso en CI. Falta ESLint.

### Refactor de UI

**Estado: Parcial.** Se extrajeron `ProtocolSettingsPanel` y la lógica CSV.
`AppShell.tsx` todavía concentra login, roles, formularios y tarjetas; falta
separar primitivas de UI.

### Tests adicionales

**Estado: Parcial.** Agregados tests de Settings (decode/ref/hook/panel), CSV,
PWA y accesibilidad con axe. Faltan property-based, devnet/localnode,
regresión visual y CI cruzada con Aiken.

### Documentación viva

- Sitio de docs (Astro Starlight) si el volumen crece.
- CHANGELOG y versionado del paquete.
- Diagramas de secuencia para create/claim/cancel.

### Observabilidad

- Errores estructurados y correlación por tx.
- Sentry o equivalente.
- Timeline de estados de una transacción (construida, firmada, enviada,
  incluida).
- Métricas de uso del dashboard.

### Auditoría externa

Revisión externa del validador, del vault y de la configuración de despliegue
antes de mainnet. La auditoría interna está en
[`security-audit.md`](security-audit.md).

## Límites conocidos (no son roadmap)

Estos puntos son decisiones actuales, no tareas pendientes:

- No hay backend propio ni base de datos de negocio.
- Empresas/trabajadores se derivan de las streams activas.
- Los alias son locales al navegador.
- La comisión de creación ya es trustless (S-03); las streams de direcciones
  anteriores no se migran.
- Las streams de la dirección anterior no se migran.
- El mínimo de pago/continuación sigue siendo 1,5 ADA; el cierre final cubre el
  remanente con la wallet del trabajador.
- La pausa frena aperturas; cobros y cierres siguen disponibles.
- El NFT de recibo es único gracias al UTxO semilla.
- La app opera en preprod; mainnet es configurable pero está bloqueada por
  defecto y pendiente de deploy/prueba real.
- Koios público impone rate limits.
- No hay notificaciones ni exportación.
- No hay auditoría de seguridad externa todavía.
