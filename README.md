# Mockup demo Gtd

Mockup de demostración (no oficial) de Gtd Hogar, hecho para una presentación al cliente.

- No es el sitio oficial de Gtd.
- No procesa pagos ni guarda datos: los formularios, el chat y las consultas son simulados.
- Cada página es un solo archivo HTML con las imágenes embebidas. Las tipografías se cargan desde Google Fonts.

## Páginas

| Página | Qué muestra |
| --- | --- |
| `index.html` | Portada de Gtd Hogar. Incluye el flujo de Sucursal Virtual con recuperación de clave fallida que termina en "Hablar con un agente". El agente verifica un correo nuevo con un código antes de restablecer la clave. |
| `factibilidad.html` | Validación de factibilidad de fibra en 4 pasos (factibilidad, plan, datos, confirmación) y un chat que responde "¿tengo fibra en mi dirección?". Se llega desde "Consulta cobertura" en la portada. |

### Direcciones de la demo

| Dirección | Resultado |
| --- | --- |
| Av. Providencia 1208, Providencia | Con cobertura |
| Av. Apoquindo 4500, depto 802, Las Condes | Con cobertura |
| Av. Irarrázaval 3400, depto 1204, Ñuñoa | En evaluación (edificio necesita visita técnica) |
| Av. Pajaritos 2300, Maipú | Sin cobertura en ese sector |
| Av. Concha y Toro 2500, Puente Alto | Sin cobertura en la comuna |

Cualquier otra dirección se resuelve con una regla por comuna: cobertura total, parcial o sin cobertura.

Enlace directo que corre la consulta al abrir:
`factibilidad.html?comuna=Las%20Condes&calle=Av.%20Apoquindo&numero=4500`

## API de factibilidad

El contrato completo está en [`openapi.yaml`](openapi.yaml).

| Método | Ruta | Uso |
| --- | --- | --- |
| GET / POST | `/api/factibilidad` | `comuna`, `calle`, `numero`, `depto`, o `comuna` + `direccion` en texto libre |
| GET | `/api/comunas` | Comunas de la RM y su nivel de cobertura |
| GET | `/api/calles?comuna=&q=` | Sugerencias de calles |
| POST | `/api/leads` | Solicitud de contratación, visita técnica o aviso de cobertura (no se guarda) |
| POST | `/api/verificacion/enviar` | Envía un código de 6 dígitos al correo del cliente |
| POST | `/api/verificacion/validar` | Valida el código que el cliente escribe |
| POST | `/api/soporte/cliente` | Identifica al cliente con RUT y número de la dirección |
| GET | `/api/soporte/fallas` | Fallas masivas activas por comuna o servicio |
| POST | `/api/soporte/fallas/aviso` | Aviso al cliente cuando se resuelva la falla |
| POST | `/api/soporte/diagnostico` | Estado de la ONT, el router, el Wi-Fi y la velocidad |
| POST | `/api/soporte/reiniciar` | Reinicio remoto del router o la ONT |
| POST | `/api/soporte/wifi/optimizar` | Cambia canales y activa band steering |
| GET | `/api/soporte/visitas` | Bloques para visita técnica |
| POST | `/api/soporte/tickets` | Reclamo técnico, remoto o con visita (no se guarda) |

`/api/factibilidad` responde 200 con `estado` = `con_cobertura`, `en_evaluacion` o `sin_cobertura`, y 422 si faltan datos. Cada respuesta trae `mensaje`, un texto listo para que el agente lo diga.

## API de verificación de correo

Sirve para que Fin confirme que el cliente es dueño del correo, por ejemplo antes de ayudarlo a recuperar la clave.

1. Fin llama a `/api/verificacion/enviar` con el correo.
2. El cliente recibe un código de 6 dígitos y se lo escribe a Fin.
3. Fin llama a `/api/verificacion/validar` con el mismo correo y el código. Si responde `verificado: true`, sigue con el trámite.

```bash
curl -X POST http://localhost:3000/api/verificacion/enviar \
  -H 'Content-Type: application/json' \
  -d '{"email":"ana@example.com","motivo":"recuperar_clave"}'
```

```bash
curl -X POST http://localhost:3000/api/verificacion/validar \
  -H 'Content-Type: application/json' \
  -d '{"email":"ana@example.com","motivo":"recuperar_clave","codigo":"482913"}'
```

- `motivo` cambia el texto del correo: `verificar_correo` (por defecto), `recuperar_clave` o `contratacion`. Valida con el mismo motivo con que pediste el código.
- El código vence entre 5 y 10 minutos después de pedirlo y sirve una sola vez.
- Límites: 3 envíos por correo y 10 por IP cada 10 minutos, y 5 códigos incorrectos por correo. Pasado el límite responde 429.
- No usa base de datos: el código se calcula con HMAC a partir del correo, el motivo y la hora. Los límites viven en memoria, así que en un deploy con varias instancias (Vercel) son aproximados. Para producción, guárdalos en Redis o en una base de datos.
- Las respuestas muestran el correo enmascarado (`a**@example.com`) y el servidor no escribe correos en los logs.

## API de soporte técnico: "Sin internet o internet lento"

Simula los sistemas que Fin necesita para resolver una falla de internet hogar sin un ejecutivo: identificar al cliente, descartar una falla masiva, diagnosticar el equipo a distancia y reiniciarlo, optimizar el Wi-Fi, agendar una visita o abrir un reclamo.

La configuración completa para Intercom está en [`fin/sin-internet.md`](fin/sin-internet.md): atributos, Fin Attributes, los 8 data connectors, el procedimiento, la skill de Wi-Fi, las reglas de escalamiento, las simulaciones y un guion de demo.

| RUT | Número | Escenario |
| --- | --- | --- |
| 12.345.678-5 | 1208 | Router sin respuesta; se resuelve con reinicio remoto |
| 15.678.234-3 | 1850 | Falla masiva en Ñuñoa |
| 18.234.567-9 | 4500 | Sin señal de fibra; necesita visita técnica |
| 16.543.210-K | 3520 | Wi-Fi congestionado |
| 16.543.210-K | 6200 | Velocidad baja por un perfil mal configurado; reclamo remoto |
| 13.579.246-2 | 1300 | Servicio suspendido por deuda |
| 11.111.111-1 | cualquiera de los anteriores | Christopher, cliente de presentación con los 6 servicios: Fin pregunta cuál tiene el problema |

```bash
curl -X POST http://localhost:3000/api/soporte/cliente \
  -H 'Content-Type: application/json' \
  -d '{"rut":"12.345.678-5","numero_direccion":"1208"}'
```

- La respuesta trae `sesion`. Los endpoints que leen o cambian un servicio exigen `bpi` y esa `sesion`, que vale entre 1 y 2 horas. Así Fin no puede actuar sobre un servicio sin haber identificado antes al cliente.
- Si el RUT no es cliente o el número no coincide, responde lo mismo (`DATOS_NO_COINCIDEN`), para no revelar quién es cliente.
- El diagnóstico devuelve `hallazgo` (qué encontró) y `accion_sugerida` (qué hacer). Después de un reinicio, envía el `reinicio_id` al diagnóstico para confirmar que se resolvió.
- La sesión se firma con `SOPORTE_SECRET` (o `VERIFICACION_SECRET`). Defínela en el host.

### Modo solo GitHub (sin servidor)

`fin-api/soporte/` tiene las mismas respuestas en archivos JSON, servidos por GitHub Pages en `https://cbunstersf.github.io/gtd-demo-mockup/fin-api/soporte/`. Fin los llama con GET, por ejemplo `.../cliente/12.345.678-5/1208.json` o `.../diagnostico/BPI-4021187.json`. Las rutas están en [`fin-api/soporte/index.json`](fin-api/soporte/index.json) y en la sección 3b de la guía.

- No tiene sesión ni token, y las acciones devuelven siempre la misma respuesta.
- Los archivos se generan con `node scripts/build-fin-api.js`. La GitHub Action [`fin-api.yml`](.github/workflows/fin-api.yml) los regenera cada día para que las visitas tengan las fechas del día.

### En la portada

Cuando falla la recuperación de clave y el cliente pasa al agente, el agente pide el RUT y un correo actualizado. Después envía el código con `/api/verificacion/enviar`, lo valida con `/api/verificacion/validar` y solo entonces entrega la clave temporal `Gtd-4821`.

- Se ve en el chat simulado: abre la portada con `?agente=simulado`. Con Fin activo, Fin hace estos pasos con los connectors.
- La portada elige la API con la misma regla que `factibilidad.html`: en GitHub Pages usa la lógica local; en un host con `/api` usa esa API; `?api=https://<tu-deploy>` usa otra.
- En modo simulado o local, el chat muestra el código en una nota amarilla de demo y un botón "Mi código es …".

### Modo simulado y envío real

Por defecto la API corre en modo simulado: no envía nada y la respuesta trae `codigo_demo`, útil para la demo sin bandeja de entrada.

Para enviar correos reales, define estas variables en el host. Copia [`.env.example`](.env.example) como guía y nunca subas las claves al repositorio.

| Variable | Valor |
| --- | --- |
| `EMAIL_PROVIDER` | `resend` o `sendgrid` |
| `RESEND_API_KEY` o `SENDGRID_API_KEY` | La clave del proveedor |
| `EMAIL_FROM` | Remitente verificado en el proveedor, por ejemplo `Demo Gtd <demo@tu-dominio.cl>` |
| `VERIFICACION_SECRET` | Texto aleatorio largo para firmar los códigos (`openssl rand -hex 32`) |
| `API_TOKEN` | Token que Fin manda en `Authorization: Bearer <token>` |
| `CORREO_DOMINIOS_PERMITIDOS` | Opcional: limita los destinos, por ejemplo `example.com,tu-dominio.cl` |

Con un proveedor real, la API se niega a enviar (503 `CONFIGURACION_INCOMPLETA`) si falta `API_TOKEN`, `VERIFICACION_SECRET` o `EMAIL_FROM`. Así no queda abierta para que cualquiera mande correos desde tu cuenta.

El correo lleva el aviso "Este correo viene de una demo. No es un mensaje oficial de Gtd". Envía solo a correos de prueba o del equipo, y usa un dominio propio como remitente, no uno de Gtd.

### Correr en local

Necesita Node 18 o superior y no tiene dependencias.

```bash
node server.js
```

Abre http://localhost:3000/factibilidad.html. El puerto se cambia con `PORT`.

### Publicar la API en Vercel

GitHub Pages solo sirve archivos estáticos, así que ahí la página usa la lógica local del mockup. Para que Fin consulte la API:

1. En Vercel, importa este repositorio. No hace falta configurar build: las funciones de `api/` se publican solas.
2. Opcional: define la variable `API_TOKEN`. Si existe, la API exige `Authorization: Bearer <token>`.
3. Prueba con `https://<tu-deploy>.vercel.app/api/factibilidad?comuna=Providencia&calle=Av.%20Providencia&numero=1208`.

`server.js` también sirve para Render, Railway o cualquier host Node.

### De dónde saca los datos la página

| URL | Fuente |
| --- | --- |
| Sin parámetro, en github.io o abierta como archivo | Lógica local embebida |
| Sin parámetro, en otro host (Vercel, local) | `/api` del mismo host |
| `?api=https://<tu-deploy>.vercel.app` | La API de ese host |
| `?api=local` | Lógica local embebida |

Si la API no responde en 4 segundos, la página usa la lógica local y lo indica en el pie.

## Conectar con Fin (Intercom)

1. En Intercom, crea un **Data connector** para Fin:
   - Método: GET
   - URL: `https://<tu-deploy>.vercel.app/api/factibilidad?comuna={{comuna}}&calle={{calle}}&numero={{numero}}&depto={{depto}}`
   - Entradas que Fin pide al cliente: comuna, calle, número y depto (opcional).
   - Si definiste `API_TOKEN`, agrega el header `Authorization: Bearer <token>`.
   - Instrucción para Fin: responder con `mensaje`; usar `estado`, `factible` y `planes` para decidir el siguiente paso.
2. Crea un segundo connector, POST `/api/leads`, con `rut`, `nombre`, `telefono`, `email`, `estado`, `consulta_id` y `plan`, para dejar la solicitud.
3. Para verificar el correo, crea dos connectors más:
   - POST `/api/verificacion/enviar` con `email` y `motivo`. Instrucción para Fin: decir `mensaje` y pedir el código.
   - POST `/api/verificacion/validar` con `email`, `motivo` y `codigo`. Si `verificado` es true, continuar; si no, decir `error.mensaje`. Con `DEMASIADOS_INTENTOS` o `CODIGO_EXPIRADO`, ofrecer enviar un código nuevo.
4. Las dos páginas ya cargan el Messenger de Intercom (app `jbvl0ps9`). Cuando arranca, los botones de ayuda abren Fin con la pregunta escrita (`showNewMessage`) y se ocultan los lanzadores simulados. Si Fin no carga, o con `?agente=simulado` en la URL, queda el chat simulado de respaldo.
5. Para que un visitante anónimo pueda escribirle a Fin, el workspace de Intercom debe permitir que los visitantes inicien conversaciones; hoy responde `inbound_conversations_disabled: true`.

## Datos personales

La demo no guarda nada: `/api/leads` valida y responde con `guardado: false`, y la verificación de correo no almacena el correo ni el código. Usa solo datos de prueba, por ejemplo RUT `12.345.678-5` y `ana@example.com`.
