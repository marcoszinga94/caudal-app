# Glosario

| Término                 | Significado                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **ADA**                 | Moneda de Cardano.                                                                                                              |
| **Lovelace**            | Unidad mínima de ADA; `1 ADA = 1.000.000 lovelace`.                                                                             |
| **Preprod**             | Testnet pública de Cardano. La app opera solo acá.                                                                              |
| **Mainnet**             | Red principal; la app la rechaza al conectar.                                                                                   |
| **UTxO**                | Salida no gastada; la unidad de estado de Cardano.                                                                              |
| **Datum**               | Datos adjuntos a un UTxO. En Caudal es inline y guarda el estado del stream.                                                    |
| **Redeemer**            | Dato que acompaña el gasto de un script; indica `Claim` o `Cancel`.                                                             |
| **Validador / script**  | Contrato Aiken que autoriza o rechaza el gasto de un UTxO.                                                                      |
| **Dirección de script** | Dirección derivada del hash del validador; custodia los UTxOs del stream.                                                       |
| **Continuación**        | Output que devuelve el stream al script con el estado actualizado.                                                              |
| **NFT de recibo**       | Token que emite `stream_nft` al crear; ata la stream a sus términos y a un UTxO semilla único, y se quema al cancelar o cerrar. |
| **Policy de creación**  | `stream_nft`: exige firma del sender, monto, comisión, seed y protocolo no pausado para acuñar el recibo.                       |
| **Reference input**     | UTxO que se lee pero no se gasta; se usa para leer Settings.                                                                    |
| **Settings**            | Instancia del protocolo con NFT y flag `pause_protocol`.                                                                        |
| **Pausa**               | Estado que bloquea aperturas (`Mint`), nunca cobros ni cancelaciones.                                                           |
| **Tesorería**           | Dirección que recibe la comisión de plataforma.                                                                                 |
| **Comisión / fee**      | 0,75 % del monto, pagado al abrir la stream; se condona si queda por debajo de 1,5 ADA (streams < 200 ADA).                     |
| **Devengado / accrued** | Parte del monto que el tiempo ya justificó.                                                                                     |
| **Withdrawn**           | Acumulado ya cobrado por el trabajador, guardado en el datum.                                                                   |
| **Colateral**           | UTxO ADA-only que se pierde si falla la validación de un script.                                                                |
| **Min-UTxO**            | ADA mínimo que debe tener un output para ser válido (~0,97 ADA).                                                                |
| **ExUnits**             | Presupuesto de memoria/pasos para ejecutar un script.                                                                           |
| **Validity range**      | Ventana de slots en la que una tx es válida; el contrato usa el lower bound como “ahora”.                                       |
| **CIP-30**              | API estándar de wallets Cardano en el navegador.                                                                                |
| **Provider**            | Servicio que lee/escribe la cadena. El cliente usa Koios; Blockfrost/Demeter requieren proxy.                                   |
| **Koios**               | Provider público usado por defecto, detrás de un proxy mismo-origen.                                                            |
| **Blueprint / CIP-57**  | Representación compilada del contrato que la app usa para derivar el script.                                                    |
| **Vault**               | Cuentas de prueba cifradas en Supabase (opcional).                                                                              |
| **Magic link**          | Link de acceso por email usado por Supabase Auth.                                                                               |
| **Alias**               | Nombre local que el admin le asigna a una empresa o trabajador.                                                                 |
| **Cuenta de prueba**    | Wallet derivada de una frase semilla para alternar roles en preprod.                                                            |
| **Admin**               | Wallet en `PUBLIC_ADMIN_ADDRESSES`; ve el protocolo y el dashboard.                                                             |
| **Empresa**             | Wallet que abre y cancela streams.                                                                                              |
| **Trabajador**          | Wallet destinataria de una stream; cobra lo devengado.                                                                          |
| **Stream**              | Contrato de pago continuo de una empresa a un trabajador.                                                                       |
