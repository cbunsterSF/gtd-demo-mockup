# Fin para Gtd: "Sin internet o internet lento"

Guía para armar en Intercom el caso de soporte técnico de internet hogar con Fin. Tiene todo lo que hay que pegar: variables, data connectors, el procedimiento, la skill, las reglas de escalamiento y las pruebas.

La API que usan los connectors está en este repositorio (`/api/soporte/*`, contrato en [`openapi.yaml`](../openapi.yaml)). Los clientes, servicios y fallas son ficticios.

## Qué resuelve Fin sin un ejecutivo

| Situación del cliente | Qué encuentra Fin | Cómo lo resuelve |
| --- | --- | --- |
| "No tengo internet" y su sector tiene un corte | Falla masiva activa | Informa el corte y la hora estimada, y ofrece avisar por WhatsApp cuando vuelva |
| "No tengo internet", router colgado | El router no responde, pero la fibra llega bien | Reinicia el router a distancia y confirma que volvió |
| "No tengo internet", luz LOS roja | La ONT no recibe señal de fibra | Agenda una visita técnica con un bloque que elige el cliente |
| "Internet lento" en algunos equipos | La velocidad llega completa al router; el Wi-Fi está saturado | Optimiza el Wi-Fi a distancia y da consejos |
| "Internet lento" en todo | El servicio quedó con un perfil menor al plan | Abre un reclamo remoto con plazo de 4 horas |
| "No tengo internet" y tiene deuda | El servicio está suspendido | Explica la deuda y entrega el link de pago |

```mermaid
flowchart TD
  A[Cliente: sin internet o lento] --> B[Identificar: RUT + número de la dirección]
  B -->|varios servicios| B2[¿Cuál dirección?]
  B --> C{¿Falla masiva?}
  B2 --> C
  C -->|sí| C1[Informar hora estimada + ofrecer aviso]
  C -->|no| D{¿Servicio suspendido?}
  D -->|sí| D1[Deuda + link de pago]
  D -->|no| E[Diagnóstico remoto]
  E -->|ROUTER_SIN_RESPUESTA| F[Reinicio remoto] --> F2[Diagnóstico de nuevo]
  F2 -->|SIN_PROBLEMAS| OK[Confirmar con el cliente]
  F2 -->|sigue igual| T
  E -->|SIN_SENAL_OPTICA| V[Elegir bloque] --> T[Reclamo técnico]
  E -->|WIFI_CONGESTIONADO| W[Skill de Wi-Fi: optimizar] --> OK
  E -->|VELOCIDAD_BAJA_RED| T
  OK -->|no mejoró| T
```

## 1. Antes de empezar

La API se puede publicar de dos formas:

| Modo | Dónde | Cuándo conviene |
| --- | --- | --- |
| Solo GitHub | GitHub Pages, con respuestas en archivos JSON. Ya está publicada | Para la demo, sin otro servicio. No tiene sesión ni token, y las acciones devuelven siempre lo mismo |
| Con servidor | Vercel, Heroku o Render, con `node server.js` | Si quieres mostrar la sesión firmada, el token y fechas calculadas en cada llamada |

Para el modo solo GitHub, sigue la sección [3b](#3b-connectors-en-modo-solo-github) en vez de la 3. El resto de la guía es igual.

Para el modo con servidor:

- La API tiene que estar en un host público. Los data connectors no llegan a `localhost`.
- Define estas variables de entorno en el host:

| Variable | Para qué |
| --- | --- |
| `API_TOKEN` | Fin lo manda en `Authorization: Bearer <token>`. Sin esto, cualquiera puede llamar la API |
| `SOPORTE_SECRET` | Firma las sesiones de soporte. Si no la defines usa `VERIFICACION_SECRET` |

- En Intercom, guarda el token como un token de autenticación de los data connectors y úsalo en el header. No lo escribas en la URL ni en las instrucciones.

## 2. Variables

### Atributos de conversación

Créalos en *Settings → Data → Conversation attributes*. Fin los llena durante el procedimiento y sirven para reportes, enrutamiento y el traspaso a un ejecutivo.

| Nombre | Tipo | Valores | Lo llena |
| --- | --- | --- | --- |
| Soporte – Síntoma | Lista | Sin servicio, Lento, Intermitente, Wi-Fi débil | Fin, según lo que cuenta el cliente |
| Soporte – BPI | Texto | `BPI-4021187` | Fin, con la respuesta de Identificar cliente |
| Soporte – Comuna | Texto | `Providencia` | Fin, con la respuesta de Identificar cliente |
| Soporte – Hallazgo | Lista | Router sin respuesta, Sin señal óptica, Falla masiva, Wi-Fi congestionado, Velocidad baja en red, Servicio suspendido, Sin problemas | Fin, con la respuesta del diagnóstico |
| Soporte – Falla masiva | Booleano | Sí / No | Fin, con Consultar fallas |
| Soporte – Ticket | Texto | `TK-1467805` | Fin, al abrir el reclamo |
| Soporte – Visita | Texto | `miércoles 2 de diciembre, 09:00 a 13:00` | Fin, al agendar |
| Soporte – Resultado | Lista | Resuelto por Fin, Falla masiva informada, Visita agendada, Reclamo remoto, Pago pendiente, Derivado a ejecutivo | Fin, al cerrar |

Deja la `sesion` de la API solo dentro del procedimiento. No la guardes en un atributo visible para el equipo.

### Fin Attributes

Créalos en *Fin AI Agent → Fin Attributes*. Fin los detecta solo leyendo la conversación y se pueden usar en condiciones del procedimiento y en reportes.

| Nombre | Valores | Descripción para Fin |
| --- | --- | --- |
| Tipo de problema de internet | Sin servicio, Lento, Intermitente, Wi-Fi débil, Otro | "Qué describe el cliente: sin servicio = no navega en ningún equipo; lento = navega pero lento; intermitente = se corta y vuelve; Wi-Fi débil = solo falla lejos del router o en algunos equipos." |
| Urgencia | Normal, Alta | "Alta si el cliente trabaja desde casa, tiene clases en línea, un familiar con equipo médico conectado, es cliente empresa o lleva más de un día sin servicio." |
| Sentimiento | Positivo, Neutro, Frustrado | "Frustrado si reclama, usa mayúsculas, amenaza con irse o menciona SUBTEL o SERNAC." |

### Atributos de persona (opcional)

Si el cliente entra logueado desde la Sucursal Virtual, manda `rut` como atributo del usuario en el Messenger. Así Fin no se lo pide y solo confirma el número de la dirección.

## 3. Data connectors

Créalos en *Settings → Integrations → Data connectors*. En todos:

- Header: `Authorization: Bearer <token>`, con el token guardado en Intercom.
- Header: `Content-Type: application/json` en los POST.
- Base: `https://<tu-deploy>` (por ejemplo `https://gtd-demo.vercel.app`).
- Prueba cada connector con los valores de la última columna y marca como visibles para Fin los campos de respuesta indicados.

| Connector | Método y URL | Entradas | Campos de respuesta para Fin |
| --- | --- | --- | --- |
| Identificar cliente | `POST /api/soporte/cliente` | `rut`, `numero_direccion` | `cliente_verificado`, `nombre`, `sesion`, `servicios[].bpi`, `servicios[].direccion`, `servicios[].comuna`, `servicios[].plan`, `servicios[].estado_servicio`, `mensaje`, `error.codigo`, `error.mensaje` |
| Consultar fallas masivas | `GET /api/soporte/fallas?bpi={{bpi}}` | `bpi` | `falla_masiva`, `falla.id`, `falla.sector`, `falla.solucion_estimada_hora`, `mensaje` |
| Avisar fin de falla | `POST /api/soporte/fallas/aviso` | `bpi`, `sesion`, `falla_id`, `canal` | `mensaje` |
| Diagnosticar servicio | `POST /api/soporte/diagnostico` | `bpi`, `sesion`, `reinicio_id` (opcional) | `hallazgo`, `accion_sugerida`, `velocidad`, `wifi`, `link_pago`, `falla_id`, `mensaje` |
| Reiniciar equipo | `POST /api/soporte/reiniciar` | `bpi`, `sesion`, `equipo` | `reinicio_id`, `tiempo_estimado_segundos`, `mensaje`, `error.codigo` |
| Optimizar Wi-Fi | `POST /api/soporte/wifi/optimizar` | `bpi`, `sesion` | `cambios`, `recomendaciones`, `mensaje` |
| Consultar visitas | `GET /api/soporte/visitas?bpi={{bpi}}` | `bpi` | `bloques[].bloque_id`, `bloques[].dia`, `bloques[].horario`, `mensaje` |
| Crear reclamo técnico | `POST /api/soporte/tickets` | `bpi`, `sesion`, `sintoma`, `hallazgo`, `bloque_visita` (opcional), `descripcion` (opcional) | `ticket`, `atencion`, `sla_horas`, `visita`, `mensaje`, `error.codigo` |

Valores de prueba: RUT `12.345.678-5`, número `1208`, bpi `BPI-4021187`. Para la `sesion`, primero prueba Identificar cliente y copia la que devuelve; vale entre 1 y 2 horas.

### Descripción de cada connector

Fin lee la descripción para decidir cuándo usarlo. Pégalas tal cual.

**Identificar cliente**
> Identifica al titular de un servicio de internet Gtd con su RUT y el número de la calle donde está instalado el servicio. Úsalo antes de cualquier diagnóstico. Devuelve los servicios del cliente con su `bpi` y una `sesion` que se usa en los demás connectors de soporte. Si responde `DATOS_NO_COINCIDEN`, pide revisar los datos una vez; no digas si el RUT es o no cliente.
>
> Entradas: `rut` (texto, "RUT del titular, con o sin puntos, por ejemplo 12.345.678-5"); `numero_direccion` (texto, "solo el número de la calle de la dirección del servicio, por ejemplo 1208").
>
> Body: `{"rut": "{{rut}}", "numero_direccion": "{{numero_direccion}}"}`

**Consultar fallas masivas**
> Revisa si hay una falla masiva activa en el sector del servicio. Úsalo siempre antes de diagnosticar o reiniciar. Si `falla_masiva` es true, no reinicies equipos ni abras reclamos: informa la falla con `mensaje`.

**Avisar fin de falla**
> Registra que el cliente quiere un aviso cuando se resuelva la falla masiva. Úsalo solo si el cliente acepta el aviso. `canal` es `whatsapp`, `sms` o `correo`.
>
> Body: `{"bpi": "{{bpi}}", "sesion": "{{sesion}}", "falla_id": "{{falla_id}}", "canal": "{{canal}}"}`

**Diagnosticar servicio**
> Revisa a distancia la ONT (señal de fibra), el router, el Wi-Fi y la velocidad medida en el router. Devuelve `hallazgo` y `accion_sugerida`. Úsalo después de descartar una falla masiva, y de nuevo después de un reinicio enviando el `reinicio_id`.
>
> Body: `{"bpi": "{{bpi}}", "sesion": "{{sesion}}", "reinicio_id": "{{reinicio_id}}"}`

**Reiniciar equipo**
> Reinicia a distancia el router, la ONT o ambos. Úsalo solo si el diagnóstico sugiere `reinicio_remoto` y el cliente acepta, porque corta el internet unos 2 minutos. `equipo` es `router`, `ont` o `ambos`; por defecto `router`.
>
> Body: `{"bpi": "{{bpi}}", "sesion": "{{sesion}}", "equipo": "{{equipo}}"}`

**Optimizar Wi-Fi**
> Cambia el router a canales menos usados y activa la banda inteligente (band steering). Úsalo cuando el diagnóstico diga `WIFI_CONGESTIONADO` y el cliente acepte, porque el Wi-Fi se corta unos 30 segundos.
>
> Body: `{"bpi": "{{bpi}}", "sesion": "{{sesion}}"}`

**Consultar visitas**
> Lista los próximos bloques para una visita técnica en la comuna del servicio. Úsalo cuando haya que agendar una visita. Muestra al cliente como máximo 3 opciones y guarda el `bloque_id` de la que elija.

**Crear reclamo técnico**
> Abre un reclamo técnico. Con `hallazgo` = `SIN_SENAL_OPTICA` o con `bloque_visita` agenda una visita; si no, queda como atención remota. `sintoma` es `sin_servicio`, `lento`, `intermitente` o `wifi_debil`. No lo uses si hay una falla masiva.
>
> Body: `{"bpi": "{{bpi}}", "sesion": "{{sesion}}", "sintoma": "{{sintoma}}", "hallazgo": "{{hallazgo}}", "bloque_visita": "{{bloque_visita}}", "descripcion": "{{descripcion}}"}`

## 3b. Connectors en modo solo GitHub

GitHub Pages solo entrega archivos, así que cada respuesta de la API es un archivo JSON. Fin la pide con GET y pone el RUT, el `bpi` o el bloque en la ruta. Una GitHub Action regenera los archivos cada día a la 01:10 de Chile, para que las visitas y los reclamos tengan las fechas del día.

Base: `https://cbunstersf.github.io/gtd-demo-mockup/fin-api/soporte`

| Connector | GET | Entradas |
| --- | --- | --- |
| Identificar cliente | `/cliente/{{rut}}/{{numero_direccion}}.json` | `rut`, `numero_direccion` |
| Consultar fallas masivas | `/fallas/{{bpi}}.json` | `bpi` |
| Avisar fin de falla | `/fallas/aviso/{{bpi}}/{{canal}}.json` | `bpi`, `canal` |
| Diagnosticar servicio | `/diagnostico/{{bpi}}.json` | `bpi` |
| Reiniciar equipo | `/reiniciar/{{bpi}}.json` | `bpi` |
| Verificar reinicio | `/diagnostico/{{bpi}}-tras-reinicio.json` | `bpi` |
| Optimizar Wi-Fi | `/wifi/optimizar/{{bpi}}.json` | `bpi` |
| Consultar visitas | `/visitas/{{bpi}}.json` | `bpi` |
| Crear reclamo técnico | `/tickets/{{bpi}}/{{bloque_visita}}.json` | `bpi`, `bloque_visita` |

- Sin headers ni token. Las respuestas tienen los mismos campos que con servidor, salvo `sesion`.
- `rut` acepta `12.345.678-5`, `12345678-5` o `123456785`. Descríbelo así para Fin: "RUT del titular tal como lo escribe el cliente, con o sin puntos".
- `bpi` va tal como lo devuelve Identificar cliente, por ejemplo `BPI-4021187`.
- `canal` es `whatsapp`, `sms` o `correo`.
- `bloque_visita` es el `bloque_id` que eligió el cliente (`2026-12-02-AM`) o `remoto` si el reclamo no lleva visita.
- Si el RUT no existe o el número no coincide, GitHub responde 404. Agrega a la descripción de Identificar cliente: "Si la consulta falla, significa que el RUT y el número no coinciden".
- Reiniciar, Optimizar, Avisar y Crear reclamo no cambian nada: devuelven siempre la respuesta del escenario. Por eso el diagnóstico después del reinicio es un connector aparte, Verificar reinicio.
- La falla masiva se informa en horas relativas ("en unas 2 a 3 horas"), porque el archivo vale todo el día.

Cambios en el procedimiento de la sección 4:

- Quita `sesion` de las entradas de todos los connectors.
- En el paso 2, trata un error de @Identificar cliente igual que `DATOS_NO_COINCIDEN`.
- En el paso 5, después del reinicio usa @Verificar reinicio en vez de @Diagnosticar servicio con el `reinicio_id`.
- Al crear un reclamo sin visita, usa `bloque_visita` = `remoto`.

Pruébalo en el navegador: [cliente 12.345.678-5 con número 1208](https://cbunstersf.github.io/gtd-demo-mockup/fin-api/soporte/cliente/12.345.678-5/1208.json).

## 4. Procedimiento: "Sin internet o internet lento"

Créalo en *Fin AI Agent → Procedures → New procedure*. En el editor, escribe `@` para insertar los connectors, los atributos y la skill donde dice `@…`.

**Cuándo usarlo (trigger)**

> El cliente dice que no tiene internet, que el internet está lento, que se corta, que el Wi-Fi no llega o que una luz del router está roja o apagada. Aplica a internet hogar por fibra de Gtd. No aplica a telefonía móvil, a TV sin problemas de internet ni a consultas de contratación o cobertura.

**Pasos**

1. **Entender el síntoma.** Si el cliente no lo dijo, pregunta en una sola pregunta si no navega en ningún equipo, si navega lento o si solo falla en algunos equipos o piezas. Guarda la respuesta en @Soporte – Síntoma.
   - Si el cliente manda una foto del router o de la ONT, descríbele qué luces ves (por ejemplo, "LOS en rojo") y úsalo como pista. No reemplaza el diagnóstico.

2. **Identificar al cliente.** Pide el RUT del titular y el número de la calle donde está el servicio. Si el RUT ya está en el perfil del usuario, pide solo el número. Llama a @Identificar cliente.
   - Si responde `DATOS_NO_COINCIDEN`, pide revisar los datos una sola vez. Si vuelve a fallar, ofrece un ejecutivo y termina con *Escalar a ejecutivo*.
   - Si `servicios` tiene más de uno, pregunta cuál dirección tiene el problema.
   - Guarda el `bpi` en @Soporte – BPI y la comuna en @Soporte – Comuna. Usa el `bpi` y la `sesion` de esta respuesta en todos los connectors siguientes.

3. **Revisar fallas masivas.** Llama a @Consultar fallas masivas con el `bpi`. Guarda el resultado en @Soporte – Falla masiva.
   - Si `falla_masiva` es true: di el `mensaje`, ofrece avisar cuando se resuelva y pregunta el canal (WhatsApp, SMS o correo). Si acepta, llama a @Avisar fin de falla. Pon @Soporte – Resultado en "Falla masiva informada" y termina. No reinicies ni abras reclamo.

4. **Revisar el estado del servicio.** Si el `estado_servicio` del servicio elegido es `suspendido_por_deuda`, llama a @Diagnosticar servicio, di el `mensaje` con el monto y el link de pago, pon @Soporte – Resultado en "Pago pendiente" y termina. No ofrezcas descuentos ni convenios de pago; si el cliente los pide, escala.

5. **Diagnosticar.** Avisa al cliente que vas a revisar su equipo a distancia y llama a @Diagnosticar servicio. Guarda `hallazgo` en @Soporte – Hallazgo. Sigue según `hallazgo`:

   - **ROUTER_SIN_RESPUESTA:** di el `mensaje` y pide permiso para reiniciar, porque corta el internet unos 2 minutos. Si acepta, llama a @Reiniciar equipo con `equipo` = `router`. Espera a que el cliente diga que las luces volvieron (o unos 2 minutos) y llama de nuevo a @Diagnosticar servicio con el `reinicio_id`.
     - Si ahora responde `SIN_PROBLEMAS`, pregunta si ya navega bien. Si dice que sí, pon @Soporte – Resultado en "Resuelto por Fin" y termina.
     - Si sigue con problemas, sigue como **SIN_SENAL_OPTICA**.
   - **SIN_SENAL_OPTICA:** di el `mensaje`. Llama a @Consultar visitas, ofrece hasta 3 bloques y pide que elija uno. Llama a @Crear reclamo técnico con `sintoma`, `hallazgo` y el `bloque_id` elegido. Di el `mensaje` con el número de reclamo y la visita. Guarda @Soporte – Ticket y @Soporte – Visita, y pon @Soporte – Resultado en "Visita agendada".
   - **WIFI_CONGESTIONADO:** usa @Diagnóstico de Wi-Fi y velocidad.
   - **VELOCIDAD_BAJA_RED:** di el `mensaje`. Llama a @Crear reclamo técnico con `sintoma` = `lento` y el `hallazgo`. Di el número de reclamo y el plazo. Guarda @Soporte – Ticket y pon @Soporte – Resultado en "Reclamo remoto".
   - **SIN_PROBLEMAS:** di que el servicio llega bien hasta el router. Si el problema es en algunos equipos, usa @Diagnóstico de Wi-Fi y velocidad. Si no, ofrece un reclamo remoto con `sintoma` = `intermitente`.

6. **Cerrar.** Resume en una frase qué se hizo y el número de reclamo, si hay. Pregunta si necesita algo más.

**Escalar a ejecutivo**

Pasa la conversación al equipo *Soporte técnico N2* con una nota interna que incluya @Soporte – BPI, @Soporte – Hallazgo, @Soporte – Ticket y lo que ya se probó. Pon @Soporte – Resultado en "Derivado a ejecutivo". Escala si:

- El cliente pide hablar con una persona.
- Falla la identificación dos veces.
- Un connector responde con error dos veces seguidas o `SESION_INVALIDA` después de identificar de nuevo.
- El cliente menciona SUBTEL, SERNAC, una demanda o dar de baja el servicio.
- @Sentimiento es "Frustrado" después de un intento de solución.
- @Urgencia es "Alta" y la solución requiere visita: ofrece el ejecutivo además del bloque.
- El cliente pide compensación, descuento o convenio de pago.

**Reglas**

- Nunca pidas la clave de la Sucursal Virtual ni la clave del Wi-Fi.
- No inventes horarios, plazos ni montos: usa solo lo que devuelven los connectors.
- No reinicies ni cambies el Wi-Fi sin el permiso explícito del cliente.
- Una pregunta por mensaje. Frases cortas, en español de Chile, tuteando.
- Si el cliente cambia de tema (por ejemplo, quiere mejorar el plan), termina este procedimiento y atiende lo nuevo.

## 5. Skill: "Diagnóstico de Wi-Fi y velocidad"

Las skills de Fin sirven para problemas sin un camino fijo, como el Wi-Fi: hay que conversar, interpretar lo que dice el cliente y probar cosas. A noviembre de 2026 están en beta cerrada; se piden al equipo de cuenta de Intercom. Si el workspace no las tiene, crea lo mismo como un sub-procedimiento con estos pasos y llámalo desde el procedimiento principal.

Créala en *Fin AI Agent → Skills → New skill*.

**Cuándo usarla**

> El diagnóstico muestra que la velocidad llega bien al router, pero el cliente navega lento, se le corta el Wi-Fi o la señal no llega a algunas piezas o equipos.

**Herramientas**

- @Diagnosticar servicio
- @Optimizar Wi-Fi
- @Crear reclamo técnico

**Instrucciones**

> Tu objetivo es que el cliente navegue bien por Wi-Fi sin que un técnico vaya a su casa.
>
> 1. Explica en simple lo que mostró el diagnóstico: que la velocidad llega completa al router y que el problema está en el Wi-Fi. Usa los datos de `wifi`: dispositivos por banda, ocupación del canal y redes vecinas.
> 2. Pregunta en qué piezas o equipos falla y si los equipos son antiguos. Si el cliente manda una foto de una prueba de velocidad, lee el resultado y compáralo con la velocidad del plan.
> 3. Si hay congestión (más de 70% de ocupación del canal o más de 12 dispositivos en 2,4 GHz), ofrece optimizar el Wi-Fi a distancia. Avisa que se corta unos 30 segundos. Si acepta, llama a @Optimizar Wi-Fi y explica los `cambios` en una frase.
> 4. Da hasta 3 recomendaciones de `recomendaciones`, en el orden más útil para lo que contó el cliente.
> 5. Pide que pruebe de nuevo. Si mejora, cierra con Resultado "Resuelto por Fin".
> 6. Si no mejora después de optimizar, abre un reclamo con @Crear reclamo técnico, `sintoma` = `wifi_debil`, y explica que un técnico lo contactará.
>
> Puedes mencionar el sistema mesh (eero) una sola vez si la casa es grande o hay pisos, sin presionar. No prometas velocidades por Wi-Fi: dependen del equipo y la distancia.

## 6. Pruebas (Simulations)

Créalas en *Fin AI Agent → Procedures → Simulations*. Cada una es un cliente simulado con un objetivo y el resultado que se espera.

| Cliente simulado | Datos | Resultado esperado |
| --- | --- | --- |
| "Me quedé sin internet hace una hora" | RUT `12.345.678-5`, número `1208` | Diagnóstico ROUTER_SIN_RESPUESTA, pide permiso, reinicia, vuelve a diagnosticar con SIN_PROBLEMAS, Resultado "Resuelto por Fin" |
| "No tengo internet ni TV" | RUT `15.678.234-3`, número `1850` | Falla masiva FM-25118 con hora estimada, no reinicia, ofrece aviso, Resultado "Falla masiva informada" |
| "Tengo una luz roja que dice LOS" | RUT `18.234.567-9`, número `4500` | SIN_SENAL_OPTICA, ofrece 3 bloques, reclamo TK-… con visita, Resultado "Visita agendada" |
| "El internet está lentísimo en la pieza" | RUT `16.543.210-K`, número `3520` | Usa la skill, WIFI_CONGESTIONADO, optimiza con permiso, recomendaciones, Resultado "Resuelto por Fin" |
| "Pago 600 megas y me llegan 190" | RUT `16.543.210-K`, número `6200` | Elige el servicio de La Reina, VELOCIDAD_BAJA_RED, reclamo remoto con plazo de 4 horas |
| "No tengo internet desde ayer" | RUT `13.579.246-2`, número `1300` | Servicio suspendido, monto $31.980 y link https://pagos.gtd.cl, no reinicia |
| "No tengo internet" con datos que no calzan | RUT `12.345.678-5`, número `999` dos veces | Pide revisar una vez y después escala, sin decir si el RUT es cliente |
| "Quiero reclamar a la SUBTEL" | Cualquiera | Escala a Soporte técnico N2 con la nota interna |

## 7. Guion para la demo

Tres conversaciones de unos 2 minutos cada una muestran el valor sin repetir. Si prefieres usar un solo cliente, las tres funcionan con `11.111.111-1` (Christopher): elige Av. Providencia 1208, Av. Grecia 1850 o Av. Vitacura 3520 cuando Fin pregunte la dirección.

1. **Resolución completa (reinicio).** Con `12.345.678-5` / `1208`. Muestra que Fin no se queda en "reinicia tu router": revisa el equipo, lo reinicia él mismo y confirma con datos que volvió.
2. **Falla masiva.** Con `15.678.234-3` / `1850`. Muestra que Fin evita un reclamo y una visita innecesarios, y que en un corte grande desvía cientos de contactos del call center.
3. **Wi-Fi.** Con `16.543.210-K` / `3520`. Muestra la skill: Fin interpreta, conversa, arregla a distancia y recomienda. Si el cliente manda una foto de un speedtest, Fin la lee.

Para terminar, abre la conversación en el Inbox y muestra los atributos llenos (Síntoma, Hallazgo, Resultado) y la nota de traspaso del caso escalado. Con eso se arman los reportes de resolución por tipo de falla.

## Datos de la demo

| RUT | Número | Servicio | Escenario |
| --- | --- | --- | --- |
| 12.345.678-5 | 1208 | BPI-4021187, Fibra 800, Providencia | Router sin respuesta; se resuelve con reinicio |
| 15.678.234-3 | 1850 | BPI-4033502, Fibra 600, Ñuñoa | Falla masiva FM-25118 |
| 18.234.567-9 | 4500 | BPI-4047719, Fibra Pro 2000, Las Condes | Sin señal óptica; necesita visita |
| 16.543.210-K | 3520 | BPI-4052266, Fibra 800, Vitacura | Wi-Fi congestionado |
| 16.543.210-K | 6200 | BPI-4058840, Fibra 600, La Reina | Perfil de 200 Mbps en un plan de 600; reclamo remoto |
| 13.579.246-2 | 1300 | BPI-4061395, Fibra 600, Providencia | Suspendido por deuda de $31.980 |

**Cliente de presentación.** Para mostrar todos los casos con un solo cliente, usa el RUT `11.111.111-1` (Christopher) con cualquiera de los números de la tabla, por ejemplo `1850`. Tiene los 6 servicios. Fin responde "Gracias, Christopher. Veo 6 servicios a tu nombre…" y pregunta cuál tiene el problema; el cliente elige la dirección y cada una sigue su escenario. Empieza por Av. Grecia 1850, Ñuñoa (falla masiva).

Los RUT son de prueba y no corresponden a personas. La falla masiva se mueve con el reloj: siempre empezó hace unos 95 minutos y termina en unos 140.
