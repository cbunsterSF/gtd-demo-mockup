# Mockup demo Gtd

Mockup de demostración (no oficial) de Gtd Hogar, hecho para una presentación al cliente.

- No es el sitio oficial de Gtd.
- No procesa pagos ni guarda datos: los formularios, el chat y las consultas son simulados.
- Cada página es un solo archivo HTML con las imágenes embebidas. Las tipografías se cargan desde Google Fonts.

## Páginas

| Página | Qué muestra |
| --- | --- |
| `index.html` | Portada de Gtd Hogar. Incluye el flujo de Sucursal Virtual con recuperación de clave fallida que termina en "Hablar con un agente". |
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

`/api/factibilidad` responde 200 con `estado` = `con_cobertura`, `en_evaluacion` o `sin_cobertura`, y 422 si faltan datos. Cada respuesta trae `mensaje`, un texto listo para que el agente lo diga.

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
3. Las dos páginas ya cargan el Messenger de Intercom (app `jbvl0ps9`). Cuando arranca, los botones de ayuda abren Fin con la pregunta escrita (`showNewMessage`) y se ocultan los lanzadores simulados. Si Fin no carga, o con `?agente=simulado` en la URL, queda el chat simulado de respaldo.
4. Para que un visitante anónimo pueda escribirle a Fin, el workspace de Intercom debe permitir que los visitantes inicien conversaciones; hoy responde `inbound_conversations_disabled: true`.

## Datos personales

La demo no guarda nada: `/api/leads` valida y responde con `guardado: false`. Usa solo datos de prueba, por ejemplo RUT `12.345.678-5` y `ana@example.com`.
