# Horus AI con Azure OpenAI

Estado al 03/12/2026: **adaptador implementado y probado sin red; no activado en producción.** Sustituye a Gemini como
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
desde Cajamarca. Interpretar tardó 1,16 s de mediana, 1,39 s en el percentil 90 y 2,09 s como máximo.

| Banco | Motor solo (acierta · aclara · equivocada) | Con Azure (intérprete + redacción) |
| --- | --- | --- |
| Examen (120) | 78 % · 10 % · 8 % | **86 % · 4 % · 6 %** |
| Visitante (225 turnos) | 88 % · 7 % · 4 % | **92 % · 2 % · 6 %** |

- **Lo que mejora:** las aclaraciones innecesarias bajan de 27 a 9 en los dos bancos y los aciertos suben de 292 a 309.
- **Lo que no mejora:** las equivocadas siguen prácticamente iguales en total (19 antes y 20 ahora). La IA corrige unas
  y estropea otras.
- **Errores que persisten:**
  - «¿me agregan a un grupo?» y «después de matricularme, ¿cómo ingreso?» acaban en contacto o en cambios de clases.
  - «¿soporte técnico a empresas?» acaba en capacitaciones empresariales.
  - Algunas redacciones ante preguntas ambiguas («¿son para principiantes?», «mi internet está lento»).
- **Meta no alcanzada:** el plan pedía ≤ 3 % de equivocadas.
- **Cómo se ajustó:** en cuatro iteraciones. La primera versión, que revisaba todo, empeoraba (17 % de equivocadas en
  el examen).

Para medir: `scripts/medir_oraciones.py --llm [--sin-interprete] --validar-laravel --archivo …` (gasta crédito).

## Pendiente (plan maestro)

- Fase 1: actualizar la política de privacidad y el aviso del chat, y configurar las variables en Railway.
- Fase 3: decidir si se activa `HORUS_AI_LLM_INTERPRETER_ENABLED` en producción (por defecto queda apagado) y bajar las
  equivocadas a ≤ 3 %, probablemente con mejores resúmenes de las fichas de matrícula y servicios.
- Fases 4 a 7: memoria estructurada, menos rechazos de evidencia, léxico del catálogo en el filtro de privacidad y
  confiabilidad del catálogo.
