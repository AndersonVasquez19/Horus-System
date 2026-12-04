# packages/contracts

Contratos HTTP de Horus System. Hoy contiene un único documento, [`openapi/horus-api.yaml`](openapi/horus-api.yaml), que
describe **lo que ya existe** (verificado en el código el 11/11/2026), no un diseño futuro.

## Qué cubre

- Laravel, `/api/auth/*` con JWT: `register`, `login`, `me`, `logout`.
- Laravel, chat público: `POST /chat/mensaje` (sesión y CSRF). La forma completa de la respuesta aún no está documentada;
  solo constan `respuesta` y `fuente`.
- Horus AI: `GET /health`, `GET /ready` y `POST /api/v1/chat` con `X-Horus-Service-Token`.

## Compuerta de salida del asistente (corpus compartido)

[`horus-ai/validacion-salida.json`](horus-ai/validacion-salida.json) reúne redacciones sintéticas que deben aceptarse o
rechazarse y las intenciones válidas en una abstención. Lo ejecutan pytest (`apps/ai/tests/test_corpus_validacion.py`)
contra el validador de Python y PHPUnit (`apps/api/tests/Feature/HorusCorpusValidacionTest.php`) contra la compuerta
completa de Laravel. Regla: lo que Python acepta, Laravel también. Un rechazo nuevo en cualquiera de los dos lados se
añade primero aquí. El corpus no demuestra paridad total: el filtro de nombres personales solo existe en Laravel.

Por eso `POST /api/v1/chat` añade, **solo cuando la redacción es generativa**, `generator` (`gemini`, `gemini_cache`, `azure` o `azure_cache`, según el proveedor activo) y
`fallback` (la respuesta local equivalente). Si Laravel rechaza la redacción, valida `fallback` con la misma compuerta y
la usa si la supera. Laravel envía además `X-Horus-Request-Id` (32 caracteres hexadecimales al azar) para cruzar ambos
registros sin texto del visitante.

Cuando el intérprete de Horus AI cambió la respuesta del motor (sin redactar: el texto sigue siendo el de una ficha
verificada), la respuesta trae además `interpreted` (`cambio` o `fuera_de_alcance`). Laravel la valida igual que una
respuesta local y la registra en `chatbot.consulta` con `motor=interprete`. Sin cambio, el campo no viaja.

## Qué deja fuera, a propósito

- `/api/v1/catalog/*`, `/api/v1/info` y `/api/v1/recommend`: sincronización firmada y diagnóstico entre servicios.
- Todo `/admin`: sesión, CSRF y permisos de Spatie; no es una API pública.

## Reglas

1. Fuente de verdad: el código. Si el comportamiento cambia, se cambia primero la aplicación y después este documento.
2. No se generan clientes ni se enlaza código de ejecución desde aquí todavía.
3. No se documenta ningún secreto ni valor de entorno; solo nombres de cabeceras y variables.
4. La autenticación de Next.js (cookie HttpOnly, CSRF y BFF) está decidida pero **no implementada**; cuando exista, se
   añade aquí con su propio contrato.
