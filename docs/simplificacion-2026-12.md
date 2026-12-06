# Simplificación del panel antes de la sustentación (05/12/2026)

Decisión del propietario: menos pantallas, filtros y botones; todo lo visible debe funcionar. No se tocó la base de datos
(sin migraciones), ni los controles de seguridad, ni se hizo commit.

## Retirado

**Sitio público.** Formulario de cotización de `/tecnologias/*` (su ruta BFF `api/cotizaciones` fallaba contra Laravel),
la página `solicitar-cotizacion` y el catálogo dinámico de servicios. Las tres páginas de tecnologías muestran su contenido
estático. El botón de cotización del chatbot sigue yendo a WhatsApp.

**Matrículas.** Un solo estado visible (el de cobro; «Anulada» cuando corresponde). Pestañas Todas / Con saldo / Pagadas /
Anuladas / Eliminadas; sin filtro «Pago» ni «Ordenar». El formulario de edición ya no cambia el estado ni anula: se anula con
la acción «Anular matrícula». Fuera: etiquetas operativas (`POST matriculas/{id}/etiqueta`), mensaje de bienvenida copiable,
botón «Ver perfil». «Cobro en cuotas» queda como opción secundaria a «Generar cobro».

**Pagos y búsqueda.** Páginas de redirección `pagos/*`, `cobranza`, `riesgo`, `buscar`; Caja diaria (resumen, cierre, PDF) y
exportar pagos. La tecla «/» abre la paleta Ctrl+K. Los recordatorios de pago llevan ahora a la matrícula
(`NotificacionInterna::vinculoSeguro()` reescribe los avisos antiguos).

**Exportar datos.** Fuera «Copias de la base de datos» (rutas `respaldo/copias*`) y «Salud del sistema» del panel; el respaldo
programado por consola se conserva. Exportación por paquetes (Todo, Académico, Finanzas, Atención) con fechas opcionales.

**Reportes, aprobaciones, usuarios, roles, tablero.** Sin «PDF lote» ni filtro «Registros»; sin «Nueva solicitud»/editar/eliminar
aprobaciones (solo aprobar, rechazar, reabrir; el menú las muestra solo si hay pendientes); sin borrado definitivo de usuarios,
«Copiar correo» ni filtro «Correo»; sin «Duplicar» ni «Copiar nombre interno» en roles; sin la gráfica «Matrículas por mes»
(el indicador ya trae su tendencia); sin botón «Ir a convocatorias» en certificados; indicadores sin enlaces engañosos.

**Corrección.** El PDF de reclamaciones devolvía 404 (faltaba en la lista permitida del BFF).

## Se conserva (decisión explícita)

Backend de caja diaria, aprobaciones `store/update/destroy`, `usuarios.destroy`, `SaludSistema` (lo usa `horus:vigilar-salud`),
`RespaldoLocal`, tablas y columnas de avisos externos, JWT y `chat_intents`.

## Para después del 17/12

Retirar la pila JWT `/api/auth`; el canal de avisos externos (WhatsApp Cloud/correo) y su tarea `horus:avisos-despachar`;
unificar los escritores XLSX; rutas sin consumidor (`notificaciones/conteos`, `pagos/caja-diaria/cierres`,
`matriculas/{m}/pagos`, `certificados/{c}`, `usuarios/{user}`); código del asistente PHP sin uso (`ChatKnowledge`,
`ChatIntentMatcher`, `ChatIntentSeeder`); simplificar reclamaciones (propuesta/rechazo/aceptación, filtro Canal) y el
asistente (pestaña por defecto); `system_settings` de la exportación; filtros de notificaciones; ordenar en estudiantes.

Contrato OpenAPI (`packages/contracts/openapi/horus-panel-api.yaml`): se quitaron `etiqueta` y `respaldo/copias*`.

## Fase D (backend), 05/12/2026

Retirado: rutas `GET compartido/notificaciones/conteos`, `GET academico/certificados/{id}`, `GET compartido/usuarios/{id}`
(con su contrato OpenAPI y pruebas); `ChatKnowledge`, `ChatIntentMatcher`, `ChatIntentSeeder`, `AsistenteVirtualService::buscarIntent`,
`App\Support\OldInput` y la clave `chatbot.public_catalog_enabled`; la tarea `horus:avisos-despachar` y el comando `inspire`.
Se conservan: `GET pagos/caja-diaria/cierres` (lo usan las pruebas de cierre de caja), `POST matriculas/{m}/pagos` (la usan
muchas pruebas de pagos), `RespaldoLocal::ruta/verificar`, la tabla `chat_intents` y `system_settings` en la exportación.

## Residuos del chatbot en Laravel (05/12/2026)

Retirado de las pruebas: la configuración `services.openai.*` (la clave no existe en `config/services.php`; el LLM real, Azure
OpenAI, vive en `apps/ai`), el simulacro `api.openai.com` y todo uso del modelo `ChatIntent`. Se conserva la tabla `chat_intents`
(sin cambios de esquema), `RESPUESTA_PRIVACIDAD_ANTERIOR` (el panel reconoce respuestas antiguas) y los documentos `docs/chatbot-*.md`
(`chatbot-azure-openai.md` describe el motor activo). Pendiente tras el 17/12: retirar el código de compatibilidad con columnas de
`chat_logs` (`registrar()` con reintento y siete `Schema::hasColumn`), una vez confirmadas las migraciones 000034, 000104 y 000105
en local y Railway.
