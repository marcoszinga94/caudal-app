# Guía de uso

## 1. Landing (`/`)

- **Hero:** propuesta de valor, CTA **Abrir la app** y acceso a **Ver cómo
  funciona**.
- **Tres pasos:** la empresa abre la stream, el saldo se devenga solo, el
  trabajador cobra cuando quiere.
- **Garantías:** nunca paga de más, no se cobra dos veces, la pausa frena aperturas pero no cobros.
- **Preguntas frecuentes:** cancelación, doble cobro, pausa, privacidad y estado en Cardano.
- En mobile, el menú se abre con el botón de hamburguesa; en desktop hay links
  directos a las secciones.

## 2. Login (`/app`)

### 2.1 Wallet CIP-30

1. Abrí [Lace](https://www.lace.io) o [Eternl](https://eternl.io) en **preprod**.
2. Entrá a `/app` y elegí la wallet detectada.
3. La cuenta se elige en el popup de la wallet.
4. La app rechaza una wallet en mainnet.

La wallet es la identidad: no hay usuario ni contraseña. Si cambiás de cuenta,
salí y volvé a conectar.

### 2.2 Cuentas de prueba en este navegador

- **Agregar** → nombre + frase semilla de 12 o 24 palabras. Hay que confirmar
  explícitamente que es una cuenta de prueba.
- Las cuentas de prueba se guardan **solo en `sessionStorage`** de la pestaña:
  al cerrarla desaparecen. No se persisten en `localStorage`; si una versión
  anterior dejó seeds ahí, la app las borra al cargar.
- Sirven para probar admin/empresa/trabajador sin pasar por el popup de la
  wallet. La primera vez que entrás con una cuenta no admin, la app pregunta si
  es para pagar o para cobrar.
- **Usalas solo en preprod. Nunca una frase de mainnet ni una wallet con fondos
  reales.**
- Se pueden editar y borrar con los íconos de lápiz y papelera.

### 2.3 Cuentas en la nube (opcional)

Si el proyecto tiene Supabase configurado:

1. **Iniciar sesión** es el modo por defecto: email + contraseña de la cuenta.
2. Si todavía no tenés cuenta, **Crear cuenta** con email y contraseña (mínimo 6
   caracteres). Supabase puede pedirte confirmar el mail antes de entrar.
3. **Link de email** sigue disponible: te llega un mail y abrís el link en el
   mismo dispositivo.
4. Si olvidaste la contraseña (o tu cuenta se creó con magic link y nunca tuvo
   una), usá **“¿Olvidaste tu contraseña?”** en `/app`: te lleva a
   `/forgot-password` y te envía un link que abre `/reset-password` para definir
   una nueva. Si ya tenés la sesión abierta, **“Definir contraseña”** abre
   `/change-password` y la cambia sin mandar ningún mail.
5. La primera vez, la passphrase del vault lo crea (mínimo 12 caracteres);
   después se pide para desbloquearlo. Es distinta de la contraseña de la
   cuenta.
6. Las cuentas se pueden agregar, editar, borrar, bloquear e importar desde las
   locales.

El servidor guarda solo ciphertext; la passphrase nunca se envía. Si se olvida,
las cuentas no se pueden recuperar.

## 3. Roles

El uso de la cuenta se elige una vez, al usarla por primera vez:

| Rol            | Quién lo ve                        | Qué puede hacer                          |
| -------------- | ---------------------------------- | ---------------------------------------- |
| **Empresa**    | Wallet que eligió “Para pagar”     | Abrir streams y cancelarlas              |
| **Trabajador** | Wallet que eligió “Para cobrar”    | Ver y cobrar lo devengado                |
| **Admin**      | Wallet en `PUBLIC_ADMIN_ADDRESSES` | Ver el protocolo completo y el dashboard |

La primera vez que usás una wallet que no es admin, la app pregunta para qué la
vas a usar: **Para pagar** (empresa) o **Para cobrar** (trabajador). La elección
se guarda por wallet y la app muestra **solo** el panel de ese uso. Con
**Cambiar uso** podés cambiarla cuando quieras.

Si la wallet es admin, **solo** aparece **Admin**: no se pregunta nada y no se
muestra el perfil de empresa ni el de trabajador.

### Privacidad

Caudal no ofrece privacidad de nómina: los montos, las fechas y las direcciones
del empleador y del trabajador quedan en la cadena pública de Cardano. Los alias
locales solo cambian cómo se ven los nombres en este navegador; no ocultan la
relación entre wallets ni los valores on-chain.

## 4. Empresa: abrir una stream

1. Elegí **Para pagar** la primera vez (o **Cambiar uso** si la cuenta ya tenía otro uso).
2. Completá:
   - **Dirección del trabajador** (`addr_test1…`), o elegí un empleado de la
     nómina en **Usar empleado de la nómina**.
   - **Monto total (ADA)**: mínimo 10 ADA; máximo 1.000.000.000 ADA.
   - **Duración (días)**: 1 a 365.
3. Revisá la **Comisión de apertura**: 0,75 % del monto. Si la comisión resulta
   menor a 1,5 ADA (streams de menos de 200 ADA), se condona y la app muestra
   “sin cargo”.
4. **Abrir stream** → la wallet firma y envía.
5. La stream aparece en la lista con el monto, el progreso y el tiempo
   restante.

La empresa paga el monto **más** la comisión. El monto queda bloqueado en el
script; la comisión va a tesorería.

### Nómina

Para cargar todo el equipo de una vez:

1. En **Empresa**, buscá la tarjeta **Nómina**.
2. **Elegir un archivo** (CSV/TSV) o **Pegar datos** desde Excel/Google Sheets.
   El delimitador se autodetecta. Columnas: `name,address,amount_ada,days`;
   `name` y `address` son obligatorios; monto y días usan 600 ADA y 30 días si
   faltan. Si no hay cabecera, se asume ese mismo orden y la vista previa lo
   avisa.
3. Revisá la **Vista previa**: filas válidas, errores por fila, total por
   período y equivalente mensual.
4. Elegí **Agregar o actualizar** (merge por dirección) o **Reemplazar** la
   nómina actual.
5. **Importar N empleados**. La lista queda guardada en este navegador.
6. En **Abrir un stream**, elegí el empleado en **Usar empleado de la nómina**
   para precargar dirección, monto y días. La stream se crea recién cuando
   firmás, como siempre.

La nómina **no abre streams, no firma y no mueve fondos**. Se puede exportar con
**Exportar nómina** y descargar la plantilla con **Descargar plantilla**. Límite:
500 empleados por archivo. Detalle en
[`payroll-roster.md`](payroll-roster.md).

### Contactos

Para no pegar la dirección en cada stream, la empresa puede registrar contactos:

1. En **Empresa**, completá **Agregar contacto** con nombre, apellido, cuenta
   (texto libre, por ejemplo "Nómina") y la dirección `addr_test1…`.
2. El contacto aparece en la lista con su dirección corta; se puede editar o
   eliminar.
3. Al abrir una stream, elegí el contacto en **Usar contacto** y la dirección se
   completa sola.

Los contactos se guardan solo en este navegador, como los alias del admin.

### Cancelar

En la tarjeta de la stream, **Cancelar**:

- solo la puede firmar la empresa;
- el trabajador recibe lo devengado hasta ese segundo;
- si lo devengado no llega al mínimo de salida, la empresa cubre la diferencia
  (hasta 1,5 ADA) y la app lo muestra antes de firmar;
- el resto vuelve a la empresa como cambio;
- no queda estado abierto.

## 5. Trabajador: cobrar

1. Elegí **Para cobrar** la primera vez (o **Cambiar uso** si la cuenta ya tenía otro uso).
2. La tarjeta muestra **Disponible** (lo devengado menos lo ya cobrado) y
   **Cobrar X ADA**.
3. El botón se habilita cuando hay al menos **1,5 ADA** disponibles. La pausa
   del protocolo **no** bloquea los cobros.
4. Al cobrar, la wallet firma; el pago va a tu dirección y el resto sigue
   corriendo en el script.
5. Cuando la stream termina, el botón cambia a **Cobrar y cerrar**: paga todo,
   quema el NFT y cierra el contrato sin depender de la empresa. Si el remanente
   no llega al mínimo de salida, tu wallet cubre la diferencia y la recupera en
   el mismo pago.

Notas:

- El cobro no tiene comisión: recibís el 100 % de lo devengado.
- Si faltan menos de 1,5 ADA para el mínimo, la tarjeta indica cuánto falta.
- Antes del final, si la continuación quedaría por debajo del mínimo, conviene
  cobrar un poco antes; al terminar, **Cobrar y cerrar** resuelve el remanente.
- Los montos, fechas y direcciones son públicos en Cardano: Caudal no ofrece
  privacidad de nómina.

### 5.1 Pasaporte de ingresos

1. En el panel de trabajador, buscá la tarjeta **Pasaporte de ingresos**.
2. Revisá las métricas: devengado, cobrado, disponible, contratado, streams,
   empleadores, días cubiertos y promedio mensual. **Actualizar historial**
   vuelve a leer la cadena.
3. Si solo querés compartir totales, activá **Modo privado**: el JSON deja de
   incluir el detalle por stream y la lista de empleadores.
4. Click en **Firmar pasaporte**. La wallet firma datos (CIP-30 `signData`), no
   una transacción: **no mueve fondos**.
5. Copiá o descargá el JSON. Para verificarlo, abrí `/passport`, pegalo y
   ejecutá **Verificar pasaporte**. No hace falta conectar una wallet.
6. El verificador muestra tres capas: firma CIP-30, vínculo con el script/policy
   y recomputación de las métricas desde Cardano.
7. Si alguien edita un número, la firma falla. Si el trabajador firma métricas
   infladas, la recomputación las marca como `mismatch`.

Límites:

- El historial se lee de las últimas 100 transacciones del script.
- Los montos y direcciones ya son públicos en Cardano; el pasaporte no agrega
  privacidad, solo empaqueta y firma.
- Es una atestación, no una auditoría legal ni una prueba de identidad.

## 6. Admin: panel y dashboard

### 6.1 Vista exclusiva

Cuando la wallet es admin, la app muestra **solo** el dashboard: no aparecen el
formulario de empresa, las tarjetas de stream ni los paneles de otros roles.

El resumen superior trae ocho tarjetas: empresas, trabajadores, streams activas,
pausa, bloqueado, a cobrar ahora, cobrado y comisión de creación. Debajo, una
fila fija con la comisión al abrir, la tesorería y la dirección del script con
botón para copiar. **Actualizar** relee la cadena.

La pausa se cambia desde el panel admin de la app: **Pausar** o **Reanudar**
propone el cambio y **Aplicar** lo confirma cuando vence la ventana de
seguridad. La wallet debe ser la clave de Settings (`PUBLIC_SETTINGS_AUTH_KEY_HASH`).

Con la pausa activa **no se abren streams nuevas**; los cobros y las
cancelaciones siguen funcionando. La app deshabilita el formulario de apertura y
lo explica en pantalla.

### 6.2 Solapas

El dashboard tiene tres solapas:

**Empresas**

- Una tarjeta por `sender` con streams, activas, trabajadores, bloqueado,
  cobrado y rango de fechas.
- **Ver trabajadores** despliega la tabla de trabajadores de esa empresa.

**Trabajadores**

- Una sección por empresa con la tabla de sus trabajadores: streams, activas,
  total, cobrado y vencimiento.

**Actividad**

- Historial on-chain de la dirección actual del script.
- Columnas: fecha, acción (Apertura/Cobro/Cierre), empresa, trabajador, total,
  acumulado, restante, fee y link a Cardanoscan.
- **Actualizar** relee; **Cargar más** pide otra página de 25.
- Los cierres muestran fecha y transacción, pero no empresa/trabajador (el
  datum está en la entrada gastada).

### 6.3 Alias

- El lápiz al lado de una empresa o trabajador permite ponerle un nombre.
- Se guarda en `localStorage` (`caudal:aliases`) de **ese navegador**.
- El alias se aplica en todas las solapas; no se comparte entre admins.

## 7. Errores frecuentes

| Mensaje                                         | Causa / solución                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------ |
| “La wallet está en mainnet…”                    | Cambiá Lace/Eternl a preprod.                                                              |
| “No encontramos la wallet…”                     | Instalá Lace/Eternl y recargá.                                                             |
| “La wallet no tiene tADA…”                      | Pedí tADA del [faucet de preprod](https://docs.cardano.org/cardano-testnets/tools/faucet). |
| “La wallet necesita al menos ~8 tADA…”          | Fondear para separar colateral y fee.                                                      |
| “No pudimos preparar la wallet todavía…”        | Esperá unos segundos y reintentá.                                                          |
| “Todavía no hay suficiente devengado…”          | Esperá a superar el mínimo de 1,5 ADA.                                                     |
| “Queda menos del mínimo de ADA para continuar…” | Cobrá antes de terminar; al final usá **Cobrar y cerrar**.                                 |
| “La stream todavía no terminó…”                 | El cierre final se habilita al llegar a la fecha de fin.                                   |
| “El contrato rechazó la operación…”             | Reintentá; si es una apertura, revisá la pausa del protocolo.                              |
| “La red no aceptó la transacción…”              | Recargá y reintentá; puede ser UTxO ya gastado.                                            |
| “El servicio de la red está saturado…”          | Rate limit de Koios; esperá.                                                               |
| “Cancelaste la firma en la wallet.”             | Volvé a intentar y firmá.                                                                  |
| “No encontré el UTxO de Settings…”              | Falta desplegar Settings en esa red.                                                       |
| “El link de acceso no es válido o expiró.”      | Pedí un link nuevo.                                                                        |
| “La contraseña del vault no es correcta.”       | Revisá la passphrase; no se puede recuperar.                                               |

Si una operación falla, el panel muestra un mensaje accionable y, para errores
de streams, **Detalle técnico** con la causa completa.

## 8. Consejos para el demo

1. Fondear la wallet de empresa con tADA de preprod.
2. Crear una stream de **600 ADA a 30 días** (comisión 4,50 ADA).
3. Conectar la wallet del trabajador y mostrar el saldo devengándose.
4. Cobrar una parte y mostrar que el resto sigue corriendo.
5. Volver como empresa y cancelar; mostrar el reembolso.
6. Entrar como admin y mostrar empresas, trabajadores y actividad.
7. Pausar el protocolo desde el CLI y mostrar que el cobro se bloquea.
