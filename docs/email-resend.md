# Email transaccional con Resend

Supabase incluye un SMTP de prueba con un límite muy bajo. Para recuperación de
contraseña y verificación de cuentas en serio, configurá **Resend** como SMTP.

## 1. Resend

1. Crear cuenta en <https://resend.com> y verificar el email de la cuenta.
2. **Para probar ya:** usar el remitente `onboarding@resend.dev`. Resend solo
   permite enviar a la dirección de la cuenta; sirve para un smoke test, no para
   usuarios reales.
3. **Para producción:** agregar un dominio propio en Resend → Domains y cargar
   los registros DNS (SPF/DKIM). Usar un remitente como
   `Caudal <noreply@tudominio.com>`.
4. Crear una **API key** con permiso de envío. No commitearla ni pegarla en el
   repo; guardala en Supabase.

## 2. Supabase SMTP

En Supabase → Authentication → **SMTP Settings** (o Project Settings → Auth):

| Campo        | Valor                                                    |
| ------------ | -------------------------------------------------------- |
| Host         | `smtp.resend.com`                                        |
| Port         | `465` (SSL) o `587` (STARTTLS)                           |
| Username     | `resend`                                                 |
| Password     | API key de Resend                                        |
| Sender email | `onboarding@resend.dev` (test) o `noreply@tudominio.com` |
| Sender name  | `Caudal`                                                 |

Guardar y usar **Send test email**. Si falla, revisar Authentication → Logs.

## 3. URLs de Auth

En Supabase → Authentication → URL Configuration:

- Site URL: `https://caudalapp.vercel.app`
- Redirect URLs exactas:
  - `https://caudalapp.vercel.app/app`
  - `https://caudalapp.vercel.app/reset-password`
  - `https://caudalapp.vercel.app/es/reset-password`
  - `http://localhost:4321/app`
  - `http://localhost:4321/reset-password`

Sin `/reset-password` en la allowlist, el link puede caer en el Site URL.

## 4. Rate limits

En Authentication → **Rate Limits**:

- Subir el límite de emails por hora según el plan.
- El SMTP propio no elimina los límites de Auth de Supabase; solo reemplaza el
  envío.
- La app tiene un cooldown de **60 s** en `/forgot-password` para no disparar
  envíos repetidos.

## 5. Probar el flujo

1. `/forgot-password` → ingresar el email → enviar.
2. Revisar Resend → Emails y Supabase → Auth Logs.
3. Abrir el link en el mismo navegador; debe ir a `/reset-password` (o
   `/es/reset-password`).
4. Definir la contraseña nueva y volver a `/app`.

## 6. Troubleshooting

| Error                       | Causa probable                                                   |
| --------------------------- | ---------------------------------------------------------------- |
| `email rate limit exceeded` | Límite del SMTP/Auth de Supabase. Esperar o subir el rate limit. |
| `535 Authentication failed` | API key incorrecta o usuario SMTP distinto de `resend`.          |
| `550 sender not verified`   | Remitente sin dominio verificado en Resend.                      |
| El link cae en `/app`       | Falta `/reset-password` en Redirect URLs.                        |
| `invalid or has expired`    | Link vencido o abierto en otro navegador (PKCE).                 |

## 7. Seguridad

- Usar una API key dedicada, con permiso solo de envío.
- Rotarla si se filtró.
- No guardar la key en `PUBLIC_*`, `.env` commiteado ni en el frontend.
- Si se cambia de proveedor, actualizar SMTP y probar el reset.
