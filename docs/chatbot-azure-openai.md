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

## Pendiente (plan maestro)

- Fase 1: actualizar la política de privacidad y el aviso del chat, y configurar las variables en Railway.
- Fase 3: el LLM interpreta todas las preguntas (`HORUS_AI_LLM_MODE=interprete`) y el motor responde con texto
  verificado.
- Fases 4 a 7: memoria estructurada, menos rechazos de evidencia, léxico del catálogo en el filtro de privacidad y
  confiabilidad del catálogo.
