# Documentación de Caudal

Documentación de la app de pagos por segundo sobre Cardano preprod.

La versión pública para jueces y clientes vive en la propia web: [`/docs`](../src/pages/docs.astro)
y [`/es/docs`](../src/pages/es/docs.astro).

| Documento                                                                  | Para qué                                                                          |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [`architecture.md`](architecture.md)                                       | Cómo está armado el sistema, módulos, roles, flujos, fee y seguridad.             |
| [`user-guide.md`](user-guide.md)                                           | Cómo usar la landing, crear/cobrar/cancelar streams y usar el panel admin.        |
| [`on-chain.md`](on-chain.md)                                               | Validador `stream`, datum, Settings, parámetros, direcciones e invariantes.       |
| [`operations.md`](operations.md)                                           | Setup local, variables de entorno, providers, Supabase, deploy y troubleshooting. |
| [`testing.md`](testing.md)                                                 | Unitarios, componentes, Cardano, E2E, cobertura, CI y trampas.                    |
| [`glossary.md`](glossary.md)                                               | Términos del protocolo y de Cardano.                                              |
| [`security-audit.md`](security-audit.md)                                   | Revisión de seguridad interna, hallazgos y controles.                             |
| [`verification.md`](verification.md)                                       | Resultados reproducibles de typecheck, tests, cobertura, build, E2E y Aiken.      |
| [`adr/0001-trustless-creation-fee.md`](adr/0001-trustless-creation-fee.md) | Diseño de la comisión de creación trustless (S-03).                               |
| [`roadmap.md`](roadmap.md)                                                 | Lo que falta, con los fixes de seguridad ordenados por urgencia y sin fechas.     |

## Lectura sugerida

- **Quiero correr la app:** [`operations.md`](operations.md) y después
  [`user-guide.md`](user-guide.md).
- **Quiero entender el protocolo:** [`architecture.md`](architecture.md) y
  [`on-chain.md`](on-chain.md).
- **Quiero tocar código o tests:** [`architecture.md`](architecture.md),
  [`testing.md`](testing.md) y [`roadmap.md`](roadmap.md).
- **Quiero desplegar o cambiar parámetros:** [`operations.md`](operations.md)
  y [`on-chain.md`](on-chain.md).
- **Quiero revisar seguridad:** [`security-audit.md`](security-audit.md) y la
  sección de seguridad de [`roadmap.md`](roadmap.md).

## Convenciones

- Todos los montos internos están en **lovelace** (enteros); la UI los muestra
  en ADA con formato `es-AR`.
- Todos los tiempos on-chain están en **POSIX milisegundos**.
- La red es **preprod**; las direcciones empiezan con `addr_test1`.
- “Fee” en el código es la comisión de plataforma; “stream” es el contrato de
  pago continuo.

- [Email con Resend](email-resend.md)
