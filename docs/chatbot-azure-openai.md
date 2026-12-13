# Horus AI con Azure OpenAI

Estado al 04/12/2026: **activo en producción** (`horus-ai` arranca con `llm=azure`, intérprete encendido, sin clave de Gemini; `HORUS_ADVISOR_TIMEOUT=6.5` en `horus-api`). Prueba de humo en la web: 4 consultas correctas, intérprete en menos de 1,1 s desde Railway. Sustituye a Gemini como
proveedor de IA generativa por decisión del propietario (plan maestro del chatbot, fase 2). Gemini queda como adaptador
alternativo.

## Por qué Azure OpenAI

- **Privacidad.** Microsoft no usa lo que se envía para entrenar modelos. El nivel gratuito de Gemini sí puede usar el
  contenido para mejorar los productos de Google ([chatbot-gemini.md](chatbot-gemini.md)).
- **Mismas salvaguardas.** Solo cambia el transporte HTTP. El prompt, la caché, el límite por minuto, las pausas tras
  errores y las comprobaciones de texto y de evidencia son las mismas para los dos proveedores. Laravel valida igual cada
  redacción y, si la rechaza, usa la respuesta local.

## Recurso en Azure (suscripción Azure for Students)

| Dato | Valor |
| --- | --- |
| Recurso | `horus-openai-caj` (Azure OpenAI, Standard S0), grupo `horus-ai-rg` |
| Región | North Central US (la suscripción solo permite `chilecentral`, `canadacentral`, `mexicocentral`, `northcentralus` y `brazilsouth`) |
| Endpoint | `https://horus-openai-caj.openai.azure.com/` |
| Implementación | `horus-chat`: `gpt-4.1-mini` versión 2025-04-14, tipo **Estándar global** |
| Límite | 60 000 tokens y 60 solicitudes por minuto (cuota disponible: 200 000) |
| `api-version` | `2025-01-01-preview` |
| Retirada del modelo | **13/04/2027.** La actualización automática solo cambia de versión dentro de `gpt-4.1-mini`: antes de esa fecha hay que crear una implementación con el sucesor y cambiar `AZURE_OPENAI_DEPLOYMENT` |

- **Estándar global.** La pregunta puede procesarse en un centro de datos de otro país; lo que se guarda queda en la
  geografía del recurso (EE. UU.). Microsoft puede retener entradas y salidas hasta 30 días para vigilar abusos. La
  política de privacidad debe decirlo antes de atender a personas reales (fase 1 del plan).
- **Por qué `gpt-4.1-mini`.** No es un modelo de razonamiento (responde en 1 o 2 s, dentro del margen de 3,8 s),
  admite `temperature=0` y salidas estructuradas estrictas. Los `gpt-5-*` y `o*-mini` razonan, tardan más y no admiten
  `temperature`.

### Límite por minuto: los tokens mandan

Con el contexto completo (`GEMINI_FULL_CONTEXT=true`, hasta 60 fuentes verificadas), cada llamada envía unos 27 000
caracteres, es decir, alrededor de **8 000 tokens** contando la respuesta. Con 60 000 tokens por minuto, Azure solo acepta
**unas 7 llamadas por minuto**; las demás reciben 429 y se responden con el motor local.

**Recomendación:** subir el límite de la implementación a 200 000 tokens por minuto (toda la cuota disponible). Eso da
unas 24 llamadas por minuto. No cuesta más: se paga por uso, y el límite solo es un tope.

### Costo estimado

`gpt-4.1-mini` cobra unos 0,40 USD por millón de tokens de entrada y 1,60 USD por millón de salida. A unos 8 000 tokens
de entrada y 200 de salida, cada llamada cuesta alrededor de 0,0035 USD: el crédito de 100 USD alcanza para unas
25 000 llamadas. En modo `selective` solo una parte de los mensajes llama a la IA. Conviene poner alertas de presupuesto en
*Cost Management* (20, 50 y 80 USD).

## Configuración (`apps/ai/.env` o variables del servicio `horus-ai` en Railway)

| Variable | Valor |
| --- | --- |
| `HORUS_AI_LLM_PROVIDER` | `auto` (por defecto): Azure si sus tres variables están completas; si no, Gemini si hay clave; si no, ninguno. También `azure`, `gemini` o `ninguno` |
| `AZURE_OPENAI_ENDPOINT` | `https://horus-openai-caj.openai.azure.com/`. Solo se aceptan dominios de Azure, para que un error de configuración no envíe la clave a otro sitio |
| `AZURE_OPENAI_API_KEY` | KEY 1 del recurso. **Nunca** en Laravel, en el navegador, en el repositorio ni en el chat |
| `AZURE_OPENAI_DEPLOYMENT` | `horus-chat` |
| `AZURE_OPENAI_API_VERSION` | `2025-01-01-preview` |
| `AZURE_OPENAI_MAX_RPM` | `50` (por debajo del límite de la implementación) |
| `AZURE_OPENAI_FALLBACK_DEPLOYMENT` | Opcional: otra implementación si la principal falla |

Los ajustes `GEMINI_GROUNDED_ENABLED`, `GEMINI_MODE`, `GEMINI_FULL_CONTEXT`, `GEMINI_MAX_SOURCES`,
`GEMINI_TOTAL_TIMEOUT_SECONDS`, `GEMINI_COOLDOWN_SECONDS` y `GEMINI_CACHE_*` se aplican al proveedor activo, sea cual sea.

## Cómo funciona

- **Código.** `app/services/llm_backends.py` arma la petición de cada proveedor:
  - Azure: `POST {endpoint}/openai/deployments/{implementación}/chat/completions?api-version=…`, cabecera `api-key`,
    `response_format` de tipo `json_schema` con `strict: true`.
  - El esquema se envía sin `maxItems` ni otras palabras clave que el modo estricto no garantiza; esos límites se vuelven
    a aplicar al validar la respuesta.
- **Selector.** `GeminiSelector` (`app/services/gemini.py`) conserva el nombre por compatibilidad y es común a los dos
  proveedores. `GeminiSelector.from_settings()` elige el proveedor.
- **Contrato con Laravel.** Una redacción de Azure llega con `generator` `azure` o `azure_cache`, junto con `fallback`.
  `HorusAdvisorClient::MOTORES_GENERATIVOS` la reconoce, y el registro `chatbot.consulta` muestra `motor=azure`.
- **Errores.** En todos estos casos el visitante recibe la respuesta local y el chat no se cae:
  - 400, incluido el filtro de contenido de Azure sobre la entrada
  - 401 o 403: clave inválida o crédito agotado
  - 404, 429 y 5xx
  - tiempo agotado
  - `finish_reason` distinto de `stop` (filtro de salida o respuesta cortada)
  - un rechazo (`refusal`) o JSON inválido

  Los códigos 401, 403, 404, 429 y 5xx pausan además el proveedor (`GEMINI_COOLDOWN_SECONDS`), para no repetir cada
  mensaje una llamada que va a fallar.
- **Fin del crédito.** Azure responde 401 o 403, el proveedor queda en pausa y el chat sigue con el motor local. Para
  volver a la IA: pasar la suscripción a pago por uso o configurar otra clave.

## Pruebas

- `apps/ai/tests/test_azure_openai.py` (21 casos, sin red): elección del proveedor, endpoint solo de Azure, clave fuera
  de los registros, forma exacta de la petición, caché `azure_cache`, salvaguardas comunes, cada error con respuesta local
  y pausa tras 401.
- `apps/api/tests/Feature/HorusRespaldoGenerativoTest.php`: Laravel reconoce `azure` como motor generativo, usa el
  respaldo local si rechaza la redacción y trata un motor desconocido como local.
- Una llamada real a Azure gasta crédito y requiere el permiso del propietario.

## Conexión mantenida abierta

Abrir la conexión con Azure (DNS, TCP y TLS) tarda hasta 2,5 s desde Cajamarca. Al arrancar, Horus AI hace una petición
**sin clave** a la raíz del endpoint (`GET /`, responde al instante y no consume tokens) y la repite cada
`HORUS_AI_LLM_KEEPALIVE_SECONDS` (40 s por defecto; 0 la desactiva). Así ningún visitante paga ese tiempo. httpx cierra
por defecto una conexión con 5 s sin uso; el cliente de la IA la conserva hasta 90 s.

## Fase 3: la IA interpreta, el motor responde

Con `HORUS_AI_LLM_INTERPRETER_ENABLED=true`, la IA revisa la respuesta que el motor local iba a dar
(`AdvisorEngine._interpreted`, `GeminiSelector.interpret`):

- **Qué recibe:** la consulta y una lista compacta de las fichas oficiales (id, título, tema, un resumen de
  110 caracteres y, si es el caso, `estado: no_publicado`), más la ficha que propuso el motor y su texto. Son unos
  3 900 tokens por llamada (unos 0,0016 USD), la mitad que la redacción.
- **Qué devuelve:** solo `{fuente, fuera_de_alcance}`, con `fuente` limitada por el esquema a los ids enviados.
- **Qué se muestra:** el texto verificado de la ficha elegida, o la abstención de la ficha «no publicado», o el aviso
  local de fuera de alcance. **La IA no escribe nada visible**, así que no puede inventar. Laravel lo valida como una
  respuesta local.
- **Cuándo no interviene:** cortesía, seguridad, afirmaciones sobre un curso, horario en vivo, identidad del asistente,
  abstenciones de un dato no publicado, preguntas que nombran un curso publicado y seguimientos del curso en foco.
- **Antes de redactar:** si el motor iba a pedir una aclaración o la juzgó fuera de alcance, la IA decide primero. Si
  ve una ficha clara, se responde con su texto. Si confirma que es ajena, se da el aviso local. Lo que el motor juzgó
  ajeno nunca se redacta.
- **Si falla:** con tiempo agotado (`HORUS_AI_LLM_INTERPRETER_TIMEOUT_SECONDS`, 2,5 s), cuota o error, queda la
  respuesta local.

### Medición real (03/12/2026, con permiso del propietario)

Se usó el catálogo de prueba, la redacción en modo `selective` y la validación de Laravel. La ejecución fue secuencial,
desde Cajamarca. Interpretar tarda alrededor de 1,2 s de mediana y 1,5 s en el percentil 90, con la caché de prompts
caliente.

| Banco | Motor solo (acierta · aclara · equivocada) | Primera versión | **Versión actual** |
| --- | --- | --- | --- |
| Examen (120) | 77 % · 10 % · 8 % | 86 % · 4 % · 6 % | **95 % · 0 % · 1 %** |
| Visitante (225 turnos) | 88 % · 6 % · 4 % | 92 % · 2 % · 6 % | **96 % · 0 % · 3,1 %** |

Las equivocadas bajan de 19 a 8 en los dos bancos y las aclaraciones de 27 a 0. Medición del 04/12/2026, sin cortes
por tiempo. El calificador cuenta como acierto un
listado de dos o más cursos cuando se esperaba la ficha «listado de cursos».

**Qué hizo falta, en orden:**

1. **No revisar todo.** Quedan fuera las abstenciones de un dato no publicado, los cursos nombrados y los seguimientos
   del curso en foco. Además, la IA recibe la ficha que propuso el motor y su texto, y solo la cambia si claramente no
   responde.
2. **Resúmenes más completos.** Cada ficha llega con hasta 220 caracteres de descripción y lo que «responde_a»
   (palabras clave y ejemplos). La ficha de matrícula suma «me agregan al grupo».
3. **Caché de prompts.** Instrucciones y fichas van en el mensaje de sistema y la consulta al final. Con Azure lento,
   una llamada pasó de 26 s a 1-2 s, y los cortes por tiempo bajaron de 91 a 4 en el banco de visitantes.
4. **Correcciones locales.**
   - «¿Tienen algún correo…?» ya no se toma por una pregunta de privacidad.
   - «Separar mi vacante» da los pasos de la matrícula.
   - «¿Es válido para el Estado?» va a la ficha de certificados.
   - «¿La clase la puedo ver grabada?» va a modalidades.
   - Un saludo con coma ya no se redacta.
5. **Reglas de la IA.**
   - Los servicios técnicos quedan fuera de alcance.
   - Una ficha «no publicado» no sustituye una respuesta con fuentes.
   - «No encontré un curso sobre ese tema» se corrige solo con un curso publicado o una ficha de asesoramiento
     («tengo un taller de costura y quiero que crezca»).
   - Emprender un negocio de cualquier rubro es asesoramiento empresarial, no algo ajeno («quiero abrir una bodega»).
6. **Aclaraciones por el intérprete.** Antes de redactar una aclaración, la IA busca una ficha clara: «necesito
   factura» → comprobantes; «quiero que borren mis datos» → privacidad. Arregló 9 casos sin estropear ninguno y redujo
   las redacciones a la mitad.

**Errores que quedan:**

- Respuestas defendibles que el examen califica como error:
  - «turno noche», porque el catálogo de prueba sí tiene un curso de 6 a 8 p. m.
  - «tarea de matemáticas», que se rechaza con cortesía.
  - «docentes titulados», que es una abstención honesta.
- Errores reales:
  - «me acabo de graduar…» acaba en un convenio.
  - «¿me ayudas a decidir?» acaba en formación personalizada.
  - La conversación «computación → el primero → ¿qué horario tiene?», cuando la primera interpretación se corta por
    tener la caché fría.

**Límite conocido: la caché fría.** Azure descarta la caché tras unos minutos sin uso. La primera consulta después de
una pausa envía unos 7 600 tokens sin caché y, si Azure va lento, supera los 2,5 s; entonces responde el motor local.

Para medir: `scripts/medir_oraciones.py --llm [--sin-interprete] --validar-laravel --archivo …` (gasta crédito).

### Medición del 13/12/2026 (tras la auditoría, con permiso del propietario)

Con `scripts/medir_oraciones.py --llm --validar-laravel --clasificador`, catálogo de prueba y ejecución secuencial desde
Cajamarca. La columna «solo local» es la medición previa a las correcciones, sin clasificador.

| Banco | Solo local, antes | Con Azure, después (acierta · aclara · equivocada · bloqueada) |
| --- | --- | --- |
| Visitante (225) | 90 % | **97 % · 0 % · 3 % · 0 %** |
| Examen (120) | 79 % | **98 % · 0 % · 2 % · 0 %** |
| Examen sellado (200) | 81 % | **88 % · 0 % · 11 % · 1 %** |

- El examen sellado solo sirve para medir: no se escriben reglas para sus frases. Es la cifra más cercana a lo que
  verá un visitante con frases no previstas.
- En el banco de visitantes hubo 6 tiempos agotados (respondió el motor local) y un estado que Laravel descartaba
  porque el intérprete dejaba en foco una ficha «dato no publicado»; quedó corregido después de la medición.
- El widget se probó en el navegador (Laravel, Horus AI y Next en local) con listado, comparación, varias preguntas en
  un mensaje y vigencia de un convenio, sin errores de consola.

### Puesta en marcha en local

- `apps/ai/.env`: `HORUS_AI_PORT=8001`, `HORUS_AI_REQUEST_TIMEOUT_SECONDS=6`,
  `HORUS_AI_LLM_INTERPRETER_ENABLED=true` y las variables de Azure. `apps/api/.env`: `HORUS_ADVISOR_URL` con ese
  puerto y `HORUS_ADVISOR_TIMEOUT=6.5`. La instalación de `ops/` usa su propio puerto
  ([horus-ai-operacion.md](horus-ai-operacion.md)).
- El modelo semántico se descarga una vez (`scripts\download_model.py`, unos 476 MB). Sin él, el arranque avisa
  «Modelo semántico no encontrado» y la búsqueda local trabaja solo por palabras.
- El catálogo firmado caduca a los 30 minutos: necesita el worker o una sincronización
  (`horus:advisor-operacion sync --execute`).

## Plazos (decisión del propietario, 04/12/2026)

Para no perder la IA cuando la caché de prompts está fría, se dio más plazo en lugar de pagar por mantenerla caliente:

| Capa | Plazo |
| --- | --- |
| Intérprete (`HORUS_AI_LLM_INTERPRETER_TIMEOUT_SECONDS`) | 4 s |
| Presupuesto de IA de una consulta (`HORUS_AI_LLM_BUDGET_SECONDS`): intérprete y redacción seguidos lo comparten | 5 s |
| Python por consulta (`HORUS_AI_REQUEST_TIMEOUT_SECONDS`) | 6 s |
| Laravel → Horus AI (`HORUS_ADVISOR_TIMEOUT`, en `horus-api`) | **6,5 s** (hoy 4,5 s en producción) |
| BFF de Next (`apps/web/src/lib/horus-chat.ts`) | 8 s, sin cambios |
| Widget del chat | 12 s, sin cambios |

Con la caché caliente la respuesta sigue llegando en 1 o 2 s; solo la primera consulta tras una pausa puede tardar 3 o
4 s.

## Activación en producción (checklist)

1. **Política de privacidad publicada** con la sección «Asistente Virtual (Chat)», que nombra a Microsoft Azure, y el
   enlace «Más información» del widget (`apps/web`, desplegado en Vercel).
2. **Variables de `horus-ai`:**
   - `HORUS_AI_LLM_PROVIDER=azure`
   - `AZURE_OPENAI_ENDPOINT`
   - `AZURE_OPENAI_API_KEY`
   - `AZURE_OPENAI_DEPLOYMENT=horus-chat`
   - `AZURE_OPENAI_API_VERSION=2025-01-01-preview`
   - `HORUS_AI_LLM_INTERPRETER_ENABLED=true`
   - **Quitar `GEMINI_API_KEY`:** hoy producción envía las preguntas a Gemini.
3. **Variable de `horus-api`:** `HORUS_ADVISOR_TIMEOUT=6.5`.
4. **Comprobar:**
   - La línea de arranque de `horus-ai` dice `llm=azure`.
   - `/api/v1/metrics` muestra `provider: azure` e `interpreter: true`.
   - Una conversación de prueba en la web responde bien.
   - Una semana después, revisar en los registros los valores de `motor` y `subcausa` y el gasto en Azure Cost
     Management.

## Pendiente (plan maestro)

- Revisar a la semana los registros (`llm.interpret decision=…`, `chatbot.consulta motor=…`) y el gasto en Azure.
- Medir en producción con `chatbot.consulta motor=interprete` (respuestas que el intérprete cambió) frente a `motor=local`.
- Fases 4 a 7: memoria estructurada, menos rechazos de evidencia, léxico del catálogo en el filtro de privacidad y
  confiabilidad del catálogo.
