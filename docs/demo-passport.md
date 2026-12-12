# Demo del Pasaporte de ingresos (5 minutos)

> Guion para el jurado. La demo no requiere backend, no firma transacciones y
> no cambia el contrato. Todo corre en Cardano Preprod con tADA.

## Antes de empezar

1. Tener abierta la app: <https://caudalapp.vercel.app/app> (o `just frontend`).
2. Tener una cuenta de trabajador con al menos una stream activa y, si es
   posible, un cobro parcial. Si no hay streams, crear una con la cuenta de
   empresa (600 ADA, 30 días) y volver a la cuenta de trabajador.
3. Tener el verificador en otra pestaña: `/passport`.
4. Opcional: una terminal en `caudal-app` para el CLI.

## 0:00–0:45 · El problema

- Mostrar la stream activa del trabajador y lo devengado.
- Frase: “El saldo ya está on-chain, pero si mañana este trabajador pide un
  alquiler o un crédito, le van a pedir un extracto bancario. Caudal convierte
  ese historial en una prueba de ingresos portable.”

## 0:45–1:45 · Firmar el pasaporte

1. En `/app`, cuenta de trabajador, bajar a **Pasaporte de ingresos**.
2. Mostrar las métricas: devengado, cobrado, disponible, contratado, streams,
   empleadores, días cubiertos y promedio mensual.
3. Abrir **Detalle de streams** y señalar el recibo NFT y las transacciones
   fuente.
4. Activar **Modo privado** (opcional): el JSON deja de incluir el detalle y los
   empleadores. Volver a desactivarlo para la demo completa.
5. Click en **Firmar pasaporte**. La wallet firma datos, no una transacción.
6. Mostrar el JSON firmado y los botones **Copiar JSON**, **Descargar JSON** y
   **Abrir verificador**.

Frase: “La firma es CIP-30/CIP-8. No mueve fondos: solo ata la wallet a este
JSON.”

## 1:45–2:30 · Verificar sin wallet

1. Copiar el JSON.
2. Abrir `/passport` en otra pestaña o en incógnito.
3. Pegar el JSON y click en **Verificar pasaporte**.
4. Mostrar los tres badges:
   - **Firma CIP-30: válida**
   - **Vínculo con Caudal: válido**
   - **Recomputación on-chain: coincide**
5. Abrir **Transacciones fuente** y mostrar los links a Cardanoscan.

Frase: “El verificador no confía en Caudal: vuelve a leer el script y recalcula
las métricas en la foto firmada.”

## 2:30–3:15 · Prueba de tampering

1. Volver al editor del JSON (o copiarlo a un editor de texto).
2. Cambiar `metrics.earnedLovelace` por otro número.
3. Pegar el JSON alterado en el verificador y verificar.
4. Resultado: **Firma CIP-30: inválida** y el mensaje “La firma no corresponde
   al contenido.”
5. Restaurar el JSON original y verificar de nuevo: vuelve a **válida** y
   **coincide**.

Frase: “Si el trabajador infla un número, la firma falla. Si firma un número
inflado, la recomputación on-chain lo marca como `mismatch`.”

## 3:15–4:00 · El core sigue igual

- Volver a `/app` y mostrar que **Cobrar** y **Cancelar** siguen funcionando.
- Recordar: no se cambió el validador, no cambió la dirección del script y las
  streams existentes no se tocaron.

## 4:00–5:00 · CLI y próximos pasos

```bash
just passport-verify passport.json
just passport-verify passport.json --network preprod \
  --script addr_test1wzxvu4l67grfvgmjexwmvgsd3jl6u9rfkz2l7jp45jtts0gmhlp48 \
  --policy 6a3fc04e6579a224c1711696e60fa4cefe154396f3f569c5fe52aa39
```

Salida esperada: firma válida, métricas y `Binding: ... true`.

Cierre:

- “Hoy el pasaporte es una atestación off-chain verificable.”
- “El próximo paso es un verificador Plutus V3 con `verify_ed25519_signature`
  para que un contrato de crédito o factoring lo consuma on-chain.”
- “Después: factoring del recibo y batch payroll.”

## Métricas para mencionar

- 3 capas de verificación: vínculo, firma y recomputación.
- 0 cambios de contrato, 0 dependencias nuevas, 0 backend.
- 1 firma de wallet; el resto es lectura de Cardano.
- 100 % de los tests del core siguen verdes.
- La foto firmada permite verificar aunque la cadena avance.

## Plan B

- Si la wallet no firma: usar una cuenta local de prueba (MeshWallet) desde el
  login; el flujo es idéntico.
- Si Koios no responde: la firma y el vínculo se muestran igual; la
  recomputación queda “no disponible”. El CLI verifica la firma sin red.
- Si no hay streams: crear una con la cuenta de empresa y esperar unos segundos;
  el pasaporte se actualiza con **Actualizar historial**.
