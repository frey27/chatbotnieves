# Runbook de despliegue — WhatsApp Flows (Las Nieves)

Guía paso a paso para repetir esta configuración desde cero (número real, cuenta de
Google Cloud de la empresa, etc.) sin volver a pisar los mismos baches que pisamos
la primera vez. Sigue el orden: cada paso depende del anterior.

## 0. Qué necesitas antes de empezar

- Una cuenta de Meta for Developers con acceso al negocio (Business Manager) dueño
  del número de WhatsApp real.
- Una cuenta de Google Cloud **sin restricciones de organización** (ver §2.1 — esto
  mordió la primera vez).
- Acceso a un repo de GitHub para el código (o uno nuevo).
- Un dominio/subdominio si se quiere usar Cloud Run con dominio propio (opcional).

---

## 1. Meta / WhatsApp Cloud API

### 1.1 Crear la app y el número

1. [developers.facebook.com](https://developers.facebook.com) → **Mis apps → Crear app** → caso de uso
   **"Conectarte con los clientes a través de WhatsApp"**.
2. Completa el wizard "Primeros pasos" (Get Started): te da **Phone Number ID**,
   **WABA ID** y un **Access Token temporal** (~24h).
3. Anota **App ID** y **App Secret** (Configuración de la app → Básica).

⚠️ **Bache #1 — si el número/WABA ya existía de un proyecto anterior:**
una WABA solo reenvía mensajes reales (webhook) a las apps que estén en su lista
`subscribed_apps`. El botón "Probar" de cada campo del webhook **miente** — dice
"éxito" aunque la app real nunca vaya a recibir nada, porque usa un mecanismo interno
de Meta distinto. Antes de dar por buena la configuración del webhook, verifica y
corrige con:

```bash
# Ver qué apps estan suscritas
curl "https://graph.facebook.com/v25.0/{WABA_ID}/subscribed_apps" -H "Authorization: Bearer {TOKEN}"

# Suscribir ESTA app si no aparece
curl -X POST "https://graph.facebook.com/v25.0/{WABA_ID}/subscribed_apps" -H "Authorization: Bearer {TOKEN}"
```

El **WABA ID real** es el que aparece en `entry[].id` de un payload de webhook de
verdad — no siempre coincide con el que muestra la pantalla del wizard a simple vista
(revisar con cuidado, nos confundimos de ID la primera vez).

### 1.2 Configurar el webhook (app-level)

1. Dashboard de la app → **Casos de uso → WhatsApp** (en la interfaz nueva, "WhatsApp"
   no aparece como ítem de menú separado).
2. Sección Webhook → **Callback URL** = `https://TU-DOMINIO/webhook`, **Verify token**
   = uno inventado por ti → **Verificar y guardar**.
3. En la tabla de "Webhook fields" (versión/prueba/suscribirse), suscríbete
   explícitamente a **`messages`** (no asumas que viene suscrito solo).
4. Deja apagado el toggle de "certificado de cliente" (no lo usamos, validamos con
   `X-Hub-Signature-256`).

### 1.3 Crear el Flow

1. [business.facebook.com](https://business.facebook.com) → WhatsApp Manager → **Flows** →
   crear desde cero, anota el **Flow ID**.

⚠️ **Bache #2:** un Flow recién creado (sin JSON subido) no se puede enviar con
`flow_action: "data_exchange"` — Meta rechaza con error 131009
("requires having data_api_version specified in the flow's layout"). Sube un
`flow.json` mínimo (aunque sea un placeholder de una sola pantalla) **antes** de
intentar mandar el primer mensaje de prueba:

```bash
curl -X POST "https://graph.facebook.com/v25.0/{FLOW_ID}/assets" \
  -H "Authorization: Bearer {TOKEN}" \
  --form-string "name=flow.json" --form-string "asset_type=FLOW_JSON" \
  -F "file=@flow/flow.json;type=application/json"
```

El `flow.json` necesita `"data_api_version": "4.0"` como mínimo, aunque la pantalla
sea estática.

### 1.4 Llave de cifrado del endpoint `/flow`

1. Generar un par RSA de **2048 bits**.
2. Registrar la pública:
   `POST /{PHONE_NUMBER_ID}/whatsapp_business_encryption` con `business_public_key`
   (el PEM tal cual). Verificar con GET que `business_public_key_signature_status`
   quede en `"VALID"`.
3. Guardar la **privada** como variable de entorno codificada en **Base64** (no como
   PEM con saltos de línea escapados `\n`).

⚠️ **Bache #3:** pegar el PEM con `\n` escapados en el campo de texto de un panel web
(Cloud Run, etc.) es frágil — fácil que el copy/paste rompa los saltos de línea y
Node falle al parsear la llave (`ERR_OSSL_UNSUPPORTED`). Codificar todo el PEM en
Base64 (`Buffer.from(pem).toString('base64')`) y decodificarlo en el arranque de la
app es inmune a esto — son puros caracteres alfanuméricos, no se corrompen al pegar.

### 1.5 Apuntar el Flow al endpoint

```bash
curl -X POST "https://graph.facebook.com/v25.0/{FLOW_ID}" \
  -H "Authorization: Bearer {TOKEN}" \
  --data-urlencode "endpoint_uri=https://TU-DOMINIO/flow"
```

### 1.6 Comprobación de estado del endpoint (el paso que más mordió)

⚠️ **Bache #4 — el más engañoso:** aunque el endpoint `/flow` responda perfecto a
pings manuales tuyos (verificado por fuera), el Flow en sí queda marcado
`"health_status": "BLOCKED"` con errores `app_check` y `endpoint_available` hasta que
**Meta mismo** registre una comprobación de estado exitosa. Mientras esté bloqueado,
tocar el botón del Flow en WhatsApp da un error genérico **"El punto de conexión no
devolvió un código de estado correcto"** — y lo más confuso: **ni siquiera llega una
petición a tu servidor**, así que tus logs no muestran nada raro. No es tu código, es
este chequeo pendiente.

Pasos para resolverlo, en el editor del Flow (business.facebook.com → Flows → abrir
el Flow → pestaña **"Punto de conexión"**):
1. Confirmar los 4 checks verdes: URI del endpoint, número de teléfono, firma de
   llave pública, **app de Meta conectada** (seleccionar la app en el dropdown si no
   está).
2. Click **"Realizar comprobación de estado"**.
3. Verificar con la API que `health_status.entities[FLOW].can_send_message` pasó de
   `BLOCKED` a `AVAILABLE`:
   ```bash
   curl "https://graph.facebook.com/v25.0/{FLOW_ID}?fields=health_status" -H "Authorization: Bearer {TOKEN}"
   ```

Solo después de esto el botón del Flow abre de verdad para los usuarios de prueba.

### 1.7 Tokens

- El access token del **número de prueba** expira cada ~24h (o antes, por desuso).
  Mientras se use el número de prueba, esto es normal: regenerarlo en el wizard
  "Primeros pasos" y actualizar la variable de entorno desplegada.
- **No montar un token permanente de System User todavía** si: (a) requiere
  aprobación de otro admin del Business Manager que no está disponible al toque, o
  (b) el token permanente solo aplica a un número real verificado, no al de prueba.
  Pasar a esto recién cuando haya número real — evita trabajo que luego se repite.

---

## 2. Google Cloud / Cloud Run

### 2.1 Cuenta y proyecto

⚠️ **Bache #5:** una cuenta de Google **institucional/corporativa** casi siempre
vive dentro de una organización de Cloud con políticas que bloquean habilitar APIs y
hasta crear proyectos nuevos (ni siquiera "sin organización"). Antes de perder tiempo
ahí: entra a [console.cloud.google.com/run](https://console.cloud.google.com/run) e
intenta habilitar la API. Si dice "no tienes permiso", no sigas insistiendo con esa
cuenta — usa una cuenta de Google normal (la de la empresa para el número real, o
cualquier Gmail) donde el usuario sea dueño sin restricciones. El nivel gratuito de
Cloud Run (2M requests/mes) alcanza de sobra para un bot de pedidos, no hace falta
pelear por créditos institucionales para esto.

Nota: incluso una cuenta "normal" puede traer su propia organización automática tipo
"Cloud Identity Free" (pasó con una cuenta personal) — si la creación de proyecto
falla ahí también, intenta de nuevo en unos segundos (puede ser solo demora de
propagación) antes de asumir que está bloqueada.

### 2.2 Crear el servicio

1. Cloud Run → **Crear servicio → Conecta un repositorio**.
2. **Región**: decide ANTES de crear — no se puede cambiar después sin recrear el
   servicio entero. Elegir la más cercana a los usuarios reales (ej. São Paulo /
   `southamerica-east1`, o EE.UU. si no está disponible Brasil).
3. Para conectar GitHub: si **"Developer Connect"** da un error de permisos tipo
   "necesitas acceso adicional" (bache visto en un proyecto nuevo, probablemente por
   demora de propagación de IAM), usa la opción clásica **"Cloud Build"** en su
   lugar — más simple y no tuvo ese problema.
4. Tipo de build: **Dockerfile** (ya está en la raíz del repo).
5. **Variables y secretos**: se puede pegar el archivo `.env` completo en el campo
   "Nombre" de una variable nueva para auto-rellenar todas de un tirón. Borrar
   después la variable `PORT` — Cloud Run la reserva y no deja pisarla.
6. **Autenticación**: marcar **"Permitir acceso público"** (Meta llega sin login).
7. Pestaña **Seguridad**: elegir la cuenta de servicio predeterminada de Compute
   Engine cuando la pida (campo obligatorio que puede no saltar a la vista).
8. Crear. La URL pública queda en `https://SERVICIO-xxxx.REGION.run.app`.

### 2.3 Variables de entorno necesarias

Las mismas 7 del `.env.example` del repo (`WHATSAPP_VERIFY_TOKEN`,
`WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
`WHATSAPP_FLOW_ID`, `WHATSAPP_FLOW_MODE`, `WHATSAPP_FLOW_PRIVATE_KEY_B64`) — nunca
`PORT` (la inyecta Cloud Run solo).

---

## 3. Orden recomendado para la próxima vez (resumen lineal)

1. Confirmar que la cuenta de Google Cloud a usar NO está restringida (§2.1) —
   antes de tocar nada más.
2. Crear app de Meta + número (§1.1), verificar `subscribed_apps` si el número no es
   nuevo.
3. Desplegar el servicio vacío en Cloud Run primero (§2.2), para tener ya la URL
   pública HTTPS antes de tocar nada de Meta que la necesite.
4. Configurar webhook app-level + suscripción a `messages` (§1.2).
5. Crear el Flow + subir `flow.json` placeholder (§1.3) antes del primer envío de
   prueba.
6. Generar y registrar la llave RSA, apuntar `endpoint_uri` (§1.4, §1.5).
7. Desplegar el endpoint `/flow` ya implementado, **luego** ejecutar la
   "Comprobación de estado" en el editor del Flow (§1.6) — este paso es obligatorio
   y fácil de olvidar.
8. Recién ahí probar el flujo real de punta a punta.

---

*Este documento se actualiza con cada etapa nueva (E3 en adelante) a medida que
aparezcan baches nuevos.*
