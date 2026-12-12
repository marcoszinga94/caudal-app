# Nómina local

> La empresa importa su equipo desde un CSV. Caudal guarda la nómina en este
> navegador y la usa para **precargar** el formulario de creación. No se abren
> streams, no se firman transacciones y no se mueve dinero.

## 1. Qué hace

- Sube un CSV con nombre, dirección y, opcionalmente, monto y duración.
- Valida cada fila y muestra una vista previa antes de importar.
- Guarda la nómina en `localStorage` (`caudal:roster`), igual que los contactos.
- Permite agregar/actualizar por dirección o reemplazar la nómina completa.
- Exporta la nómina actual con el mismo esquema del import.
- En **Abrir un stream**, un selector permite elegir un empleado de la nómina y
  precargar dirección, monto y días. La creación sigue siendo manual y la firma
  la decide la empresa.

## 2. Formato de entrada

Se aceptan **CSV**, **TSV** y **datos pegados** desde Excel o Google Sheets. El
delimitador se autodetecta: coma, punto y coma o tabulación.

Cabecera recomendada:

```csv
name,address,amount_ada,days
Ana Pérez,addr_test1...,600,30
Juan Gómez,addr_test1...,450,30
```

| Columna      | Obligatoria | Alias                                                                              |
| ------------ | ----------- | ---------------------------------------------------------------------------------- |
| `name`       | Sí          | `nombre`, `empleado`, `employee`, `trabajador`, `label`, `alias`                   |
| `address`    | Sí          | `direccion`, `wallet`, `billetera`, `cuenta`, `worker_address`, `employee_address` |
| `amount_ada` | No          | `amount`, `monto`, `monto_ada`, `ada`, `total`, `salario`, `salary`, `sueldo`      |
| `days`       | No          | `dias`, `duracion`, `duration`, `plazo`, `duration_days`, `duracion_dias`          |

- Si `amount_ada` no existe o la celda está vacía: **600 ADA**.
- Si `days` no existe o la celda está vacía: **30 días**.
- El monto se interpreta en ADA y acepta `600`, `600.50`, `600,50`, `1.234,56`
  o `1,234.56`.
- Se aceptan comillas, comas, punto y coma y saltos de línea dentro de campos
  citados, BOM de Excel y CRLF.
- Para Excel en español, guardá como CSV con punto y coma o copiá el rango y
  usá **Pegar datos**: el delimitador y el decimal con coma se detectan.
- La plantilla descargable tiene solo la cabecera para evitar filas de ejemplo
  inválidas.

### Sin cabecera

Si el archivo o el texto pegado **no trae cabecera**, la app asume el orden:

```text
name,address,amount_ada,days
```

La vista previa muestra el aviso “No se detectó cabecera” para que la empresa
confirme que el orden es el correcto. Ejemplo pegado desde Excel:

```text
AnaRojas;addr_test1...;500;30
```

Esto permite pegar directamente un rango de datos sin agregar la fila de
títulos.

## 3. Validación

- `name` no vacío.
- `address` válida para la red configurada (`addr_test1…` en preprod).
- `amount_ada` entre 10 ADA y el máximo del protocolo.
- `days` entero entre 1 y 365.
- Direcciones duplicadas dentro del archivo: se marca la segunda aparición.
- Máximo **500 empleados** por archivo.
- La duplicación se evalúa solo entre filas que ya son válidas: una fila rota no
  invalida la fila buena que trae la misma dirección.

La vista previa muestra filas válidas e inválidas, el total por período y el
equivalente mensual (`amount * 30 / days`).

## 4. Modos de importación

| Modo                     | Comportamiento                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------- |
| **Agregar o actualizar** | Hace merge por dirección. Una dirección existente conserva su id y recibe nombre/monto/días nuevos. |
| **Reemplazar**           | Descarta la nómina actual y deja solo las filas válidas del archivo.                                |

Después de importar, la lista queda disponible en el selector del formulario de
creación y en la propia tarjeta de nómina.

## 5. Privacidad y persistencia

- La nómina vive **solo en este navegador**, en `localStorage`.
- No hay backend, no se sube el CSV y el archivo se procesa en memoria.
- No contiene claves ni frases semilla: solo nombres, direcciones y valores
  públicos.
- Si el almacenamiento está bloqueado, la nómina vale solo durante la sesión.
- Borrar los datos del sitio elimina la nómina.

## 6. Lo que no hace (todavía)

- No crea streams.
- No firma transacciones.
- No paga a nadie.
- No guarda una copia en Supabase.

El siguiente paso natural es una acción explícita de **nómina masiva** que cree
una stream por empleado, con preview, confirmación y una firma por transacción.
Eso queda fuera de este alcance.

## 7. Tests

- `src/lib/app/roster.test.ts`: storage, merge por dirección, borrado, totales.
- `src/lib/app/roster-csv.test.ts`: CSV/TSV, autodetección de delimitador,
  comillas, BOM/CRLF, alias, defaults, decimales con coma, errores por fila y por
  archivo, límite y export.
- `src/components/PayrollRoster.test.tsx`: preview, import, replace, pegado,
  remove y errores.
- `e2e/roster.spec.ts`: una empresa local sube un CSV, pega un TSV e importa sin
  crear streams.
