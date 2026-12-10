# Roadmap

Sin fechas. Ordenado por prioridad e impacto. Cada ítem describe el problema, el
resultado esperado y, cuando aplica, la dependencia principal.

## P0 — Confianza y correctitud

### 1. Comisión de creación trustless

**Problema:** la comisión de 0,75 % la aplica la app; crear es permissionless y
una empresa puede armar la transacción sin el output a tesorería.

**Resultado esperado:** una transacción de apertura que no pague la comisión
falla on-chain.

**Opciones:**

- validador de creación que exija el output a tesorería;
- minting policy de un NFT/recibo de stream con regla de fee;
- mover la comisión a Settings y que el validador de creación la lea.

**Depende de:** cambio de contrato + redeploy + migración de streams.

### 2. Cierre limpio del stream

**Problema:** si el remanente o el pago quedan por debajo de 1,5 ADA, el cobro
final se bloquea y el polvo queda en el script hasta una cancelación.

**Resultado esperado:** un cobro final o `Close` que vacíe el stream sin dejar
fondos atrapados, respetando min-UTxO.

**Depende de:** cambio de contrato (acción o regla de continuación cero).

### 3. Cierres con empresa y trabajador en Actividad

**Problema:** en un cierre no hay output al script, así que el datum del stream
está en la entrada gastada y la fila muestra “—”.

**Resultado esperado:** la actividad muestra empresa, trabajador y montos también
en cancelaciones.

**Opciones:** leer la entrada gastada (`tx_utxos`/CBOR), indexar eventos o
guardar un log propio.

### 4. Mainnet readiness

**Problema:** la red está fijada en preprod (`NETWORK`, `networkId = 0`,
direcciones y provider).

**Resultado esperado:** selector/red configurable, guardas de mainnet, provider
y Settings por red, y un checklist de deploy.

**Depende de:** parámetros y Settings desplegados en mainnet.

### 5. Resiliencia del provider

**Problema:** Koios público tiene rate limits; no hay retries con backoff,
batching ni token.

**Resultado esperado:** reintentos, límites de concurrencia, cache más agresiva,
soporte real de `PUBLIC_KOIOS_TOKEN` y paridad Blockfrost/Demeter.

### 6. Registro global de empresas y alias

**Problema:** empresas/trabajadores se derivan de las streams activas; los alias
son locales a cada navegador.

**Resultado esperado:** perfiles/alias compartidos entre admins y persistentes
aunque la stream se cierre.

**Opciones:** tabla `profiles`/`aliases` en Supabase con RLS, metadata on-chain
(CIP-68) o un indexer propio.

## P1 — Producto

### 7. Pausa y Settings desde la app

Hoy `pause`/`unpause` se ejecutan con el CLI. Llevar el `propose + apply` a una
pantalla de admin firmada por la wallet, con estado pendiente y delay.

### 8. Notificaciones

Avisos por email o push cuando:

- el trabajador tiene saldo disponible;
- una stream está por terminar;
- la empresa cancela;
- se pausa/reanuda el protocolo.

**Depende de:** backend o servicio de notificaciones.

### 9. Exportación y reportes

- CSV de empresas, trabajadores y actividad.
- Resumen de comisiones por período.
- Vista de “cuánto pagué / cuánto cobré”.

### 10. Ciclo de vida de la stream

- Cobro final sin polvo (ver P0.2).
- Cancelación parcial o cambio de beneficiario (requiere contrato).
- Streams con hitos o schedules no lineales.
- Múltiples trabajadores por stream.

### 11. Multiactivo / stablecoins

El contrato solo custodia ADA. Soportar USDCx u otros tokens requiere cambiar
la regla de política, el fee y los cálculos de valor.

### 12. Accesibilidad, mobile y PWA

- Auditoría WCAG (foco, contraste, navegación por teclado).
- Revisión de tablas y paneles en pantallas chicas.
- Instalación PWA y estados offline.
- Internacionalización (es/en).

### 13. UX de wallet

- Detectar cambio de cuenta/red sin recargar.
- Soporte de hardware wallets.
- Extensiones CIP-30 y reconexión.
- Manejo de colateral más guiado.

### 14. Metadata y nombres on-chain

Empresa/trabajador con nombre legible sin depender de un alias local. Evaluar
CIP-68 o un registro firmado.

## P2 — Deuda técnica y calidad

### 15. Limpieza de configuración deprecada

- Eliminar `PUBLIC_FEE_BPS` del código y de los docs cuando ya no haya clientes
  viejos.
- Eliminar `config.koiosToken` o implementarlo de verdad.
- Revisar `feeFor` si queda sin uso.

### 16. Lint y formato

No hay ESLint/Prettier configurados. Agregar configuración, scripts y paso de CI.

### 17. Refactor de UI

`AppShell.tsx` concentra login, roles, formularios, tarjetas y panel. Separar en
componentes y extraer primitivas de UI (botones, inputs, badges, tablas).

### 18. Tests adicionales

- Property-based tests para devengado y fee.
- Integración contra devnet/localnode.
- Regresión visual del dashboard.
- Auditoría de accesibilidad automatizada.
- CI cruzada con los tests Aiken del repo principal.

### 19. Documentación viva

- Sitio de docs (Astro Starlight) si el volumen crece.
- CHANGELOG y versionado del paquete.
- Diagramas de secuencia para create/claim/cancel.

### 20. Observabilidad

- Errores estructurados y correlación por tx.
- Sentry o equivalente.
- Timeline de estados de una transacción (construida, firmada, enviada,
  incluida).
- Métricas de uso del dashboard.

### 21. Seguridad

- Revisión externa del validador y del vault.
- CSP y headers de seguridad en el host.
- Rate limiting/abuso en el proxy de Koios.
- Rotación de la key admin de Settings.

## Límites conocidos (no son roadmap)

Estos puntos son decisiones actuales, no tareas pendientes:

- No hay backend propio ni base de datos de negocio.
- Empresas/trabajadores se derivan de las streams activas.
- Los alias son locales al navegador.
- La comisión de creación es app-enforced.
- Las streams de la dirección anterior no se migran.
- El mínimo de pago/continuación es 1,5 ADA.
- La app es preprod-only.
- Koios público impone rate limits.
- No hay notificaciones ni exportación.
- No hay auditoría de seguridad externa.
