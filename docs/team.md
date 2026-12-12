# Equipo y nómina

> La empresa carga su equipo una vez. **Equipo** unifica la nómina y los
> contactos en una sola entidad, alimenta el dashboard y precarga el formulario
> de creación. No se abren streams, no se firman transacciones y no se mueve
> dinero.

## 1. Qué hace

- Importa miembros desde CSV/TSV o pegando datos desde Excel/Google Sheets.
- Permite agregar, editar y quitar miembros manualmente.
- Guarda el equipo en `localStorage` (`caudal:team`).
- Muestra el estado de las streams de cada miembro y el disponible para cobrar.
- Expone un dashboard de empresa con nómina mensual, bloqueado, devengado,
  pagado, cobertura y próximo cierre.
- **Usar** precarga el formulario de creación; la creación sigue siendo manual.

## 2. Modelo

```ts
type TeamMember = {
  id: string;
  name: string;
  address: string;
  account: string; // cuenta interna opcional
  amountLovelace: number; // monto por defecto
  days: number; // duración por defecto
};
```

- `name` y `address` son obligatorios.
- `account` es texto libre (Nómina, legajo, etc.).
- `amountLovelace` y `days` son los valores que se precargan al crear una stream.

## 3. Migración desde las versiones anteriores

`listTeam()` lee `caudal:team`. Si no existe, migra una vez:

- `caudal:roster` (nómina) → conserva nombre, dirección, monto y días.
- `caudal:contacts` (contactos) → nombre = `firstName + lastName`, conserva
  cuenta y dirección; monto/días por defecto 600 ADA / 30 días.
- Merge por dirección, sin duplicados.
- Las claves viejas se eliminan **solo después** de guardar `caudal:team`
  correctamente.

## 4. Formato de entrada

Se aceptan **CSV**, **TSV** y **datos pegados**. El delimitador se autodetecta:
coma, punto y coma o tabulación.

```csv
name,address,account,amount_ada,days
Ana Pérez,addr_test1...,Nómina,600,30
Juan Gómez,addr_test1...,Legajo 2,450,30
```

| Columna      | Obligatoria | Alias                                                                         |
| ------------ | ----------- | ----------------------------------------------------------------------------- |
| `name`       | Sí          | `nombre`, `empleado`, `employee`, `trabajador`, `label`, `alias`              |
| `address`    | Sí          | `direccion`, `wallet`, `billetera`, `worker_address`, `employee_address`      |
| `account`    | No          | `cuenta`, `cuenta_interna`, `internal_account`                                |
| `amount_ada` | No          | `amount`, `monto`, `monto_ada`, `ada`, `total`, `salario`, `salary`, `sueldo` |
| `days`       | No          | `dias`, `duracion`, `duration`, `plazo`, `duration_days`, `duracion_dias`     |

- Sin `amount_ada` o vacío: **600 ADA**.
- Sin `days` o vacío: **30 días**.
- El monto acepta `600`, `600.50`, `600,50`, `1.234,56` o `1,234.56`.
- Comillas, comas, punto y coma, tabulaciones, BOM de Excel y CRLF.
- **Sin cabecera**: se asume `name,address,amount_ada,days`. La vista previa lo
  avisa.
- Máximo **500 miembros** por archivo.

## 5. Validación

- `name` no vacío.
- `address` válida para la red configurada (`addr_test1…` en preprod).
- `amount_ada` entre 10 ADA y el máximo del protocolo.
- `days` entero entre 1 y 365.
- Direcciones duplicadas dentro del archivo: se marca la segunda aparición.
- La duplicación se evalúa solo entre filas válidas.

La vista previa muestra filas válidas/inválidas, total por período y equivalente
mensual (`amount * 30 / days`).

## 6. Modos de importación

| Modo                     | Comportamiento                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| **Agregar o actualizar** | Merge por dirección. Una dirección existente conserva su id y recibe nombre/cuenta/monto/días nuevos. |
| **Reemplazar**           | Descarta el equipo actual y deja solo las filas válidas del archivo.                                  |

## 7. Panel de equipo

Cada fila muestra:

- nombre y cuenta;
- dirección;
- monto y días por defecto;
- estado de stream (activa / sin stream);
- disponible para cobrar;
- acciones **Usar**, **Editar** y **Quitar**.

**Agregar miembro** abre el formulario manual con nombre, cuenta, dirección,
monto y días. **Usar** hace scroll al formulario de creación y precarga los
valores; no firma ni crea nada.

## 8. Dashboard de empresa

| KPI             | Cálculo                              |
| --------------- | ------------------------------------ |
| Equipo          | miembros del equipo                  |
| Nómina mensual  | suma de `monto * 30 / días`          |
| Streams activas | streams activas de la empresa        |
| Bloqueado       | `total - withdrawn` de las activas   |
| Devengado       | disponible para cobrar ahora         |
| Pagado          | `withdrawn` acumulado                |
| Cobertura       | miembros con stream activa / total   |
| Próximo cierre  | fin más cercano de una stream activa |

## 9. Privacidad y persistencia

- El equipo vive **solo en este navegador**, en `localStorage`.
- No hay backend, no se sube el archivo y el texto se procesa en memoria.
- No contiene claves ni frases semilla: solo nombres, direcciones, cuentas y
  valores públicos.
- Si el almacenamiento está bloqueado, el equipo vale solo durante la sesión.
- Borrar los datos del sitio elimina el equipo.

## 10. Lo que no hace

- No crea streams.
- No firma transacciones.
- No paga a nadie.
- No guarda una copia en Supabase.

## 11. Tests

- `src/lib/app/team.test.ts`: storage, migración desde roster/contactos, merge,
  alta/edición, borrado y totales.
- `src/lib/app/team-csv.test.ts`: CSV/TSV, autodetección, cuenta, comillas,
  BOM/CRLF, alias, defaults, sin cabecera, errores y límite.
- `src/components/TeamPanel.test.tsx`: importación, pegado, reemplazo, uso y
  borrado.
- `src/components/CompanyOverview.test.tsx`: KPIs y cobertura.
- `e2e/team.spec.ts`: una empresa local importa, pega y usa un miembro sin crear
  streams.
