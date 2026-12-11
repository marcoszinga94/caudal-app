# Mainnet checklist

La app queda en **preprod por defecto**. Mainnet está implementada a nivel de
configuración y guardas, pero **no se habilita sola**: hay que pedirla con
`PUBLIC_MAINNET_ENABLED=true` y desplegar los parámetros de mainnet.

## Qué ya está en el código

- `PUBLIC_NETWORK=preprod|mainnet` (default `preprod`).
- `PUBLIC_MAINNET_ENABLED=true` como flag explícito; sin él, mainnet se ignora.
- `config.networkId` (0/1) y `config.slotConfig` para wallet y actividad.
- Guarda de direcciones: tesorería y Settings tienen que ser de la red elegida.
- Cuentas locales de prueba **bloqueadas** en mainnet.
- El proxy elige el upstream de Koios por `PUBLIC_NETWORK` + el flag.
- `KOIOS_TARGET` para el proxy de Vite en dev/preview local.

## Checklist de deploy

1. **Contrato**
   - Compilar `stream`, `stream_nft` y Settings con los parámetros de mainnet.
   - Desplegar y registrar `PUBLIC_SETTINGS_POLICY_ID`,
     `PUBLIC_SETTINGS_TOKEN_NAME`, `PUBLIC_SETTINGS_ADDRESS`.
   - Verificar policy ID, dirección del script y blueprint.
2. **Variables de build (Vercel)**
   - `PUBLIC_NETWORK=mainnet`
   - `PUBLIC_MAINNET_ENABLED=true`
   - `PUBLIC_SETTINGS_POLICY_ID`, `PUBLIC_SETTINGS_TOKEN_NAME`,
     `PUBLIC_SETTINGS_ADDRESS`
   - `PUBLIC_TREASURY_ADDRESS` (mainnet)
   - `PUBLIC_ADMIN_ADDRESSES` (mainnet)
   - `PUBLIC_CREATE_FEE_BPS`
   - `PUBLIC_KOIOS_URL=/api/koios`
3. **Proxy**
   - Cargar `PUBLIC_NETWORK=mainnet` y `PUBLIC_MAINNET_ENABLED=true` también en
     el runtime de la función.
   - Redeploy y verificar que `/api/koios/tip` devuelve el tip de mainnet.
   - Mantener la regla WAF de `/api/koios/`.
4. **Dev local (opcional)**
   - `KOIOS_TARGET=https://api.koios.rest/api/v1 npm run dev`.
   - No usar cuentas locales de prueba en mainnet: están bloqueadas.
5. **Smoke test**
   - Abrir una stream chica, cobrar y cancelar.
   - Verificar fee a tesorería, dirección del script y tx en el explorer.
   - Probar pausa/reanudación de Settings: la pausa debe bloquear aperturas y
     no cobros.
6. **Rollback**
   - Volver a `PUBLIC_NETWORK=preprod` y `PUBLIC_MAINNET_ENABLED=false`.
   - Redeploy. Las streams de mainnet no se migran solas.

## Pendiente para mainnet real

- Desplegar Settings y parámetros de mainnet.
- Prueba E2E contra mainnet (hoy la suite corre en preprod/mocks).
- Auditoría externa del validador, del vault y del deploy.
