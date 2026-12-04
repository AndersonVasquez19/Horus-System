# Gemini en Horus AI

> **03/12/2026:** el proveedor elegido para producción es **Azure OpenAI** ([chatbot-azure-openai.md](chatbot-azure-openai.md)). Gemini queda como adaptador alternativo; varios valores de este documento (tiempos, límites, caché, número de fuentes) están desactualizados: los vigentes están en `apps/ai/app/core/config.py` y `apps/ai/.env.example`.

Estado del código al 29/11/2026. Sustituye la descripción anterior, que solo explicaba el selector de fuentes y afirmaba que Google no recibía el mensaje original: **con la redacción activa (predeterminada cuando hay clave) sí lo recibe y Gemini redacta texto para el visitante.**

> Los cambios del 29/11 (plazo de 2 s, controles ampliados, respaldo local, modelos, prompt v5, presentación del asistente, registro del motor y privacidad) están publicados desde los commits `03a5c96c` y `24fcd230`. Lo observado en producción está en «Comprobado en producción»; el resto se ha probado en local. El 28/11 producción ejecutaba la redacción con el prompt v2.

## Activación y modos

La integración llama a la API REST de Google con HTTPX, sin SDK adicional. Sin `GEMINI_API_KEY` todo se responde en local.

| Modo | Cuándo | Qué recibe Google | Qué ve el visitante |
| --- | --- | --- | --- |
| Redacción anclada (predeterminado) | Hay clave y `GEMINI_GROUNDED_ENABLED` no es `false` | La consulta, fichas verificadas y contexto | Texto redactado por Gemini, validado |
| Selector de fuentes | Hay clave y `GEMINI_GROUNDED_ENABLED=false` | Términos del vocabulario público y hasta tres fichas | El texto literal de la ficha elegida |
| Apagado | Sin clave | Nada | Respuesta local |

`GEMINI_GROUNDED_ENABLED=false` **no apaga Gemini**: para dejar de llamar a Google se quita la clave y se reinicia el servicio.

Variables opcionales (sin prefijo `HORUS_AI_`) y valores predeterminados:

| Variable | Predeterminado |
| --- | --- |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `GEMINI_FALLBACK_MODEL` | `gemini-3.1-flash-lite` |
| `GEMINI_TOTAL_TIMEOUT_SECONDS` | `2.0` |
| `GEMINI_COOLDOWN_SECONDS` | `120` |
| `GEMINI_MAX_RPM` | `12` (límite local, para todo el servicio) |
| `GEMINI_CACHE_TTL_SECONDS` / `GEMINI_CACHE_MAX_ENTRIES` | `600` / `256` |

**Por qué este orden.** Medición del 29/11 desde una PC, con la clave del proyecto, el catálogo de prueba, consultas sintéticas y el prompt v3. No mide Railway ni otras horas, y es una muestra pequeña.

| Modelo | Resultado |
| --- | --- |
| `gemini-3.5-flash-lite` | 44 llamadas sin tiempos agotados. Como principal (32 consultas), el recorrido completo más lento tardó 1,999 s: casi no sobra margen en un plazo de 2 s |
| `gemini-3.1-flash-lite` | Como principal, 12 de 32 llamadas se cortaron a los 2,2 s (tope que tenía entonces el código y que ya se quitó); otras 2 tardaron más de 2 s. En dos pruebas anteriores, con plazo de 2 s, agotó 8 de 24 y 9 de 17 |
| `gemini-2.5-flash-lite` (respaldo anterior) | Todas sus llamadas respondieron `404`. [Google limita los modelos 2.5 a quienes ya los usaban](https://ai.google.dev/gemini-api/docs/models): es la causa probable, aunque los registros no guardan el motivo |

Que un modelo no tenga fecha de apagado no garantiza que una clave pueda usarlo. Con el plazo de 2 s, un tiempo agotado del principal no deja tiempo para el respaldo: se usa la respuesta local. El respaldo sirve ante `404`, `429` o `5xx` rápidos, o cuando se configura un plazo mayor. Las llamadas que se dejan de esperar parecen contar en la cuota diaria.

Al 29/11, [Google indicaba](https://ai.google.dev/gemini-api/docs/deprecations) el 07/05/2027 como fecha más temprana de retiro de `gemini-3.1-flash-lite`; antes habrá que elegir otro respaldo. Google también marca `temperature` como obsoleto en los modelos recientes; el código aún lo envía.

`apps/ai/.env.example` todavía propone `GEMINI_MODEL=gemini-3.1-flash-lite`: quien lo copie conservará el orden anterior.

Si `GEMINI_MODEL` o `GEMINI_FALLBACK_MODEL` están definidas en un entorno, su valor sustituye al predeterminado. Si ambas tienen el mismo modelo, no hay respaldo.

## Cuándo se redacta con Gemini

Primero se calcula siempre la respuesta local. Gemini no interviene en las respuestas fijas de seguridad y de reglas. En el resto se invoca en estos casos (`_should_use_grounded_gemini`): varias preguntas con menos fuentes que partes; recomendación con preferencias o consulta de seis palabras o más; consulta que requiere aclaración; tema no reconocido; o coincidencia baja. Una buena respuesta no demuestra que la haya redactado Gemini: hay que mirar los registros.

## Datos que salen hacia Google

En el modo de redacción: `consulta` (hasta 1000 caracteres, tal como se escribió), `estado_sede`, hasta diez `fuentes` verificadas y, si existen, `tema_en_foco`, `perfil_visitante` y `recomendaciones_precalculadas`. No se envían historial, identificador de sesión ni datos administrativos.

El filtro de privacidad de Laravel actúa antes, pero funciona con reglas y puede dejar pasar un dato. Un ejemplo corregido el 29/11: otro número en las calles de la sede actual o anterior pasaba el filtro; ahora la excepción exige el número publicado (`FiltroDireccionSedeTest`; publicado, sin probar en producción). Con el **nivel gratuito**, las [condiciones de Google](https://ai.google.dev/gemini-api/terms) (vigentes desde el 23/03/2026, revisadas el 28/11) permiten usar el contenido para mejorar sus productos y que personas lo revisen, y piden no enviar datos personales. El uso actual es de pruebas con datos ficticios para una sustentación. Antes de atender a personas reales hay que usar un nivel de pago o apagar Gemini y actualizar la política de privacidad, que no menciona este envío.

La clave solo viaja en la cabecera `x-goog-api-key` hacia `https://generativelanguage.googleapis.com`; no va en la URL, las respuestas ni los registros.

## Controles y respaldo

1. Google debe devolver JSON con esquema: texto, identificadores de las fuentes enviadas, intención y abstención.
2. Horus AI rechaza, entre otros: precios, cifras y fechas sin evidencia, afirmaciones sobre cupos, peticiones de datos, enlaces ajenos, marcadores de los ejemplos y abstenciones con una intención no admitida.
3. El plazo total es estricto (2 s), dentro del presupuesto de Laravel (2,5 s, que incluye `/ready`). El modelo de respaldo solo se intenta tras `404`, `429`, `5xx` o tiempo agotado y si queda tiempo. Un `429` aparta el modelo durante el enfriamiento configurado; un `5xx`, hasta 30 s; un `404`, una hora (se registra como `model_not_found`). Un tiempo agotado no aparta ningún modelo: la consulta siguiente vuelve a intentarlo. Con `GEMINI_COOLDOWN_SECONDS=0` no se aparta ningún modelo.
4. Ante cualquier descarte se usa la respuesta local.
5. Si la redacción pasa, viaja con la respuesta local en `fallback`. Laravel la valida y, si la rechaza, prueba el respaldo **con la misma compuerta**; si tampoco pasa, muestra la contingencia.

Los validadores coinciden en los casos del [corpus compartido](../packages/contracts/horus-ai/validacion-salida.json), pero no son idénticos y **ninguno comprueba que cada frase sea verdadera**.

El texto del prompt está en `apps/ai/app/services/prompts.py` (`PROMPT_VERSION`). Cambiarlo exige subir la versión, que forma parte de la clave de caché.

La v4 retira la lista «Temas que NO ofreces ni afirmas». En una prueba con el prompt v3, el 3.5 contestó «No ofrecemos garantía laboral ni bolsa de trabajo» sin fuente alguna, y pasó los controles; esa frase figuraba en la lista, que es la causa probable. La v4 pide no afirmar que Horus ofrece o no ofrece algo sin fuente. Es una instrucción: **ningún control en código lo comprueba**.

**Prueba de la v4** (29/11, desde una PC, 3.5 como principal, plazo de 2 s, 32 consultas sintéticas): Google respondió las 32 sin tiempos agotados (recorrido completo: mediana 1,47 s, máximo 2,012 s) y no apareció ningún «no ofrecemos» sin fuente en las respuestas ni en los borradores. Python aceptó 21 y descartó 11: 10 por la regla de cifras y calendario y 1 por frase prohibida. Según la lectura de los borradores (el registro no indica la palabra), 7 escribían cantidades en palabras cuando la ficha usa cifras y 3 repetían días mencionados por el visitante; casi todos tenían datos correctos, salvo uno que daba por libre de lunes un curso cuya ficha no indica los días (otro estaba incompleto). Las 5 respuestas calificadas como equivocadas fueron respuestas locales tras un descarte. Además, una respuesta aceptada atribuyó a un curso una mejora que su ficha no dice, y Laravel rechazó la de ubicación y oratoria. Causa comprobada sin llamar a Google: antes de buscar datos personales, `HorusAdvisorClient::sinEntidadesVerificadas` sustituye «Silva Santisteban» y «Barrio San Sebastián», la excepción de la dirección oficial deja de coincidir y «Jr. … 1170» se trata como un domicilio (`pii_salida`). Afecta a una redacción que mencione la sede con esa dirección; la respuesta local verificada sí pasa. **Corregido el 29/11** (autorizado por el propietario): ese paso retira primero la dirección de la sede completa, solo con el número 1170; otro número, otra calle o un interior se siguen bloqueando (`HorusCorpusValidacionTest`). Está publicado, pero en producción no se ha visto una redacción de Gemini con la dirección.

La v5 pide escribir las cantidades como figuran en la ficha, no repetir los días del visitante que no estén en las fuentes y no decir que un curso cubre una necesidad, mejora una habilidad o evita un día si su ficha no lo dice. Los controles de Horus AI sobre la redacción no cambiaron.

**Prueba de la v5** (29/11, en las mismas condiciones que la v4): Google respondió las 32 sin tiempos agotados (recorrido completo: mediana 1,39 s, p95 1,81 s, máximo 2,001 s). Python aceptó 27 y descartó 5: 2 por repetir «lunes» sin evidencia, 2 por la frase prohibida «horario es de» y 1 porque pedía enviar el comprobante y datos (el control actuó como debía). Al leer las respuestas no apareció ningún «no ofrecemos» sin fuente; una aceptada quedó incompleta. Las 3 calificadas como equivocadas fueron respuestas locales tras un descarte y mostraron fallos del motor local (días ocupados, modalidad y «otra opción»), corregidos después sin cambiar el prompt. Laravel rechazó 1 por la dirección (párrafo de la v4). **Límite:** la v5 se ajustó viendo esas mismas 32 consultas; el resultado es optimista y no mide preguntas nuevas.

## Comprobado en producción

El 29/11, mirando Railway y la web, con las fichas publicadas ese día:

- `horus-api` y `horus-ai` desplegados; `horus-ai` arranca con `gemini-3.5-flash-lite` como principal, `gemini-3.1-flash-lite` como respaldo, `grounded=True` y `catalog=loaded`. En Railway ambas variables de modelo están definidas.
- Dos redacciones del 3.5 (`motor=gemini`, `outcome=answered`): Google respondió en 813 y 1153 ms; en Horus AI, 859 y 1253 ms.
- La respuesta local sobre «no puedo los lunes», tras `24fcd230`, explica que las fichas no detallan los días.

**No observado en producción:** el modelo de respaldo, la respuesta local de respaldo de Laravel, una redacción con la dirección de la sede ni las respuestas de identidad. Dos redacciones no permiten asegurar disponibilidad, tiempos ni calidad.

Queda un caso sin cubrir en la respuesta local por días: si unas fichas publican días y otras no, y ninguna coincide, todavía dice que ningún curso coincide.

## Diagnóstico

| Servicio | Registro |
| --- | --- |
| Horus AI | `horus_ai.startup gemini_enabled=… model=… fallback=… grounded=… catalog=…`; `gemini.grounded outcome=model_not_found model=…` (aviso: revisar el modelo configurado); `gemini.grounded outcome=… subcausa=…`; `chat rid=… motor=local\|gemini\|gemini_cache …` |
| Laravel | `chatbot.consulta {rid, motor}`; `chatbot.redaccion_descartada {rid, subcausa}`; `chatbot.advisor_fallo {causa, latencia_ms}` |

`rid` es un identificador aleatorio por consulta, común a ambos. Ninguno de estos registros guarda el texto del visitante. `/api/v1/info` informa `generative_model` (el modelo que redacta, o `none`) y `selection_model`; `/api/v1/metrics` da contadores.

## Comprobación

Desde `apps/ai`. Las pruebas usan credenciales ficticias y transporte simulado:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe scripts\evaluar_gemini.py
```

El segundo comando no sale a la red: calcula la línea base local de 32 consultas sintéticas y comprueba cuáles llegarían a Gemini. Con `--guardar`, si una redacción se descarta, el archivo incluye lo que devolvió Google (`borrador`) y las `subcausas` registradas; solo ocurre en el evaluador, con consultas inventadas, y el servicio no guarda esos textos. Con `--real` llama a Google y gasta cuota; requiere permiso del propietario y el ejecutor seguro (ver la cabecera del script). Las pruebas simuladas no acreditan disponibilidad, cuotas, latencia, facturación ni calidad de las respuestas reales.

Referencias oficiales: [claves de Gemini](https://ai.google.dev/gemini-api/docs/api-key), [GenerateContent REST](https://ai.google.dev/api/generate-content), [salida estructurada](https://ai.google.dev/gemini-api/docs/structured-output), [niveles de pensamiento](https://ai.google.dev/gemini-api/docs/thinking).
