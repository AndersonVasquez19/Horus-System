# Auditoría de Matrículas, Certificados, Estudiantes, Cursos, Ediciones y Reportes (30/11/2026)

Alcance: solo estas seis secciones del panel (`/admin/academico`), backend y frontend, con autorización expresa del
propietario. La auditoría se desarrolló y probó sin tocar bases reales (SQLite en memoria). Después el propietario pidió
aplicar los cambios en local, subirlos a `main` (commit `a7b90e81`, que desplegó a producción) y aplicó él mismo las
migraciones de producción (ver «Migraciones nuevas»).

## Decisiones del propietario

1. **Seguimiento 360°:** se retira la línea de tiempo. Las notas internas quedaron como tarjeta propia y después se retiraron
   también (ver «Ficha del estudiante en un modal»); no se borran datos.
2. **Módulos nuevos:** importación de estudiantes desde Excel, estados automáticos de ediciones y Reportes con fechas y tipos nuevos.
3. **Unicidad de matrícula:** se mantiene por curso (sin cambiar el índice).
4. **Certificados:** emisión estricta, con excepción de administrador y motivo.
5. **Ficha pública:** el panel solo propone valores; nunca la rellena ni la publica sola.

## Errores corregidos

| Problema | Corrección |
| --- | --- |
| 7 botones de exportación respondían 404 (faltaban en la lista blanca del BFF) | Rutas añadidas en `operaciones-panel.ts` |
| El Excel de certificados mostraba siempre «No» en «Enviado correo» | Lee `correo_enviado_at` |
| Un curso con más de 10 matrículas en ediciones no se podía editar | El tope cuenta solo las que usan cupo del curso |
| «Abrir siguiente edición» bloqueaba en orden inverso al de matrículas | Orden curso → edición |
| La exportación de ediciones ignoraba el filtro de curso y no avisaba del recorte | Corregido |
| La emisión por lote no contaba las omisiones por deuda | Corregido |
| El formulario de edición de matrícula permitía elegir un curso que el servidor rechaza si hay edición | El selector se bloquea con explicación |
| La emisión y anulación de certificados se guardaban con la hora de Lima como si fuera UTC | Se guardan en UTC |
| El reporte de pagos cargaba todo en memoria en cada página | Se pagina y totaliza en la base |

**Datos:** los certificados emitidos o anulados **antes** de la corrección conservan `emitido_en` y `anulado_en` 5 horas
atrás. En la base **local** se corrigió el único afectado el 30/11/2026, con autorización y respaldo previo
(`apps/api/storage/app/private/respaldos/`, ignorado por Git). En **producción** el propietario corrigió los 2 afectados (ambos
anulados) en una transacción, con copia previa (`pg_dump`) y los valores anteriores en la tabla
`certificados_respaldo_horas`; según su salida de terminal quedaron `emitido_en = created_at` y `anulado_en = updated_at`.

**Error corregido después:** al guardar en UTC, el PDF del certificado y la verificación pública mostraban la fecha en UTC (un
día más si se emitía después de las 19:00 en Lima). Ahora usan el día de Lima.

## Cambios de comportamiento

### Interfaz
- Todos los formularios de las seis secciones son modales centrados. «Matricular con pago» quedó dentro del modal único de matrícula.
- Los filtros se aplican al cambiar, con «Limpiar filtros». Matrículas filtra por curso; Certificados, por curso, fechas y orden.
- Estudiantes se ordena por columna. «Desactivar» se llama «Eliminar» (solo la etiqueta).
- Etiquetas de cobro unificadas en `lib/panel/formato.ts`.

### Validaciones y autocompletado
- Fecha de matrícula entre 2020 y hoy, nunca posterior al fin de su edición.
- Una edición abierta o en curso no puede terminar en el pasado; el inicio no se mueve si ya empezó o tiene matriculados.
- Un curso con ediciones abiertas o en curso no se inactiva ni se archiva.
- Matrícula con pago: 422 si el curso no es el de la edición.
- DNI: consulta automática al completar 8 dígitos; si ya está registrado se responde con los datos locales, sin llamar a JSON.pe.
- Nueva edición: modalidad, cupos y nombre propuestos desde el curso. Siguiente edición: fechas propuestas con la misma duración.

### Curso y ficha pública
El formulario de la ficha pública se rellena con los datos del **curso**: nombre, modalidad, duración («180 horas») y
horario, siempre que se abre (ficha nueva o existente); si difieren de lo publicado, lo dice. En una ficha nueva copia además
la descripción (hasta 500 caracteres; si tiene datos que la web no admite no se copia y se explica) y propone la vigencia
(hoy + 30 días). Fecha de inicio, certificación, temario e inscripción no se completan solos. Nunca precio, cupos ni código.
La web solo cambia al pulsar «Autorizar y publicar». En pantalla el campo `resumen` se llama «Descripción».

Esto **sustituye** la primera versión, que proponía datos de la próxima edición, avisaba de diferencias y marcaba el listado
con «Ficha desactualizada»: confundía y se retiró por decisión del propietario (aviso, enlace «Usar datos del curso», insignia,
filtro y los campos `diferencias` y `ficha_desactualizada` de la API).

### Permisos y datos
- Sin `pagos.ver` no salen importes en el reporte de matrículas, el Excel de matrículas, las listas del curso y de la edición ni el
  listado y detalle de matrículas (pagado y saldo; el estado del cobro y el precio de lista del curso sí se muestran).
- `POST matriculas/{id}/encuesta` exige `matriculas.editar`.
- La constancia usa `throttle:admin-heavy-read` (60 por minuto). No se usó `admin-export` porque son 6 por minuto compartidos
  entre todas las exportaciones: imprimir constancias en ventanilla habría bloqueado las descargas.

### Certificados
Bloquean: edición en borrador o cancelada, matrícula **sin cobro registrado**, saldo pendiente y, si se configura, edición sin
cerrar. Un administrador puede emitir con motivo (auditado). El lote carga los cobros de una vez y lista quién quedó fuera y por
qué. Los cursos gratuitos sin obligación requieren la excepción de administrador.

### Módulos nuevos
- **Importar estudiantes** (`estudiantes.importar`, solo admin): plantilla, vista previa y confirmación con la huella del mismo
  archivo. Mismas reglas que el alta manual; hasta 1000 filas y 1 MB; los DNI ya registrados no se modifican; auditoría sin datos
  personales.
- **Estados automáticos** (`horus:ediciones-estados`): `abierta → en_curso` el día de inicio y `en_curso → cerrada` 7 días
  después del fin. **Apagado por defecto**; se activa con `EDICIONES_ESTADOS_AUTO_ENABLED=true` (margen:
  `EDICIONES_DIAS_PARA_CERRAR`). `--simular` previsualiza sin escribir. El listado avisa y filtra las que requieren atención.
- **Reportes:** rango de fechas y edición; tipos nuevos `ediciones` (`convocatorias.ver`), `certificados` (`certificados.ver`) y
  `estudiantes_sin_matricula` (`estudiantes.ver`), con Excel y PDF.

## Migraciones nuevas (aplicadas en local y en producción)

| Migración | Efecto |
| --- | --- |
| `2026_11_30_000106_add_certificados_emitido_unico` | Índice único: un certificado emitido por matrícula. Se detiene sin cambiar nada si ya hay duplicados |
| `2026_11_30_000107_add_estudiantes_importar_permission` | Crea `estudiantes.importar` y lo concede a `admin` sin resincronizar roles |
| `2026_11_30_000108_add_matriculas_exportar_listas_permission` | Crea `matriculas.exportar-listas` y lo concede a `admin` sin resincronizar roles |

En producción las ejecutó el propietario (`migrate --force`); las tres terminaron en `DONE`.

## Del plan, no implementado

- **Fecha de matrícula no anterior a 30 días antes del inicio:** se descartó; rechazaría las preinscripciones hechas con meses de anticipación.
- **Restringir cursos y fichas a presencial o virtual:** no se aplicó porque el catálogo web autoriza semipresencial.
- **Límites de cupos y fecha de nacimiento enviados por el backend:** siguen como constantes en `apps/web` con el mismo valor que Laravel.
- **Ediciones del curso dentro de las opciones de matrícula** (ahorrar una petición): no se hizo.
- **Paginar los matriculados de una edición:** no hace falta con el tope de 10 cupos. La ficha del curso muestra hasta 100 estudiantes, con el total y un enlace a Matrículas.

## Descargas con datos personales

Las listas del curso (Excel y PDF), las de la edición (Excel y lista de aula) y el historial PDF del estudiante exigen, además de
los permisos de lectura, `matriculas.exportar-listas` (decisión del propietario, 30/11/2026): un permiso separado de
`matriculas.exportar`, que queda solo para el Excel de todas las matrículas y ya no abre las listas. Por defecto solo lo tiene
`admin`: `coordinador` y `secretaria` no ven esos botones salvo que se les conceda en Roles y permisos. Un rol al que se le
hubiera concedido `matriculas.exportar` a mano necesita ahora también este para descargar listas. Lo crea la migración `000108`.

## Ficha del curso en un modal (30/11/2026)

En el listado de Cursos cada fila conserva solo «Ver», que abre la ficha en un modal sobre el listado: acciones arriba
(Nueva edición, Matricular, Editar, Duplicar; Archivar dentro de «Más») y las pestañas Resumen, Estudiantes, Ediciones,
Publicación web e Historial. Los permisos no cambian.

- El modal lo controla la dirección (`?ver=<id>`, con `pestana` y `preparar`): Atrás lo cierra, los filtros se conservan y
  `router.refresh()` lo actualiza. `/admin/academico/cursos/{id}` redirige a esa dirección.
- Se abre cuando el servidor responde al cambio de dirección (el botón «Ver» muestra un indicador mientras tanto) y muestra un
  esqueleto mientras carga el contenido. Cerrar es inmediato.
- El diálogo compartido ignora los eventos de un diálogo abierto encima y se cierra cuando Next oculta su página.
- **Error corregido:** abrir un curso con ficha publicada devolvía 500 en el código local sin publicar (`detalle()` no cargaba
  `vigente_hasta`); lo introdujo esta misma auditoría. Cubierto por `FichaCursoPublicadoTest`.

## Rediseño de la ficha del curso

- Nombre, estados, botones y pestañas quedan fijos arriba del modal y solo se desplaza el contenido; el alto es fijo para que
  no salte al cambiar de pestaña. Las pestañas van en una fila, deslizable en celular.
- Todas las pestañas comparten el mismo patrón (`ficha-curso/bloque.tsx`). Publicación web separa la vista previa, la
  información adicional y la autorización; el formulario se agrupa en cuatro bloques (`ficha-publica/`).
- El historial por bloques también se aplica en la ficha del estudiante.
- La pestaña Publicación web vuelve a leer los datos si el curso cambia estando abierta.

## Ficha del estudiante en un modal

La ficha usa el mismo modal que Cursos (`/admin/academico/estudiantes?ver=<id>`; la dirección antigua redirige). Cada fila
del listado deja solo «Ver». Arriba, fijos: nombre, DNI, estado, Matricular, WhatsApp, Historial PDF, Editar y, en «Más»,
Eliminar; debajo, las pestañas Resumen, Matrículas, Certificados e Historial, con los permisos de antes. Las piezas comunes
viven en `components/shared/ficha/` y `lib/panel/ficha-modal.ts`.

- El espacio en blanco venía de poner Matrículas en la misma fila que los datos personales. En celular, fecha, estado y cobro
  pasan debajo del curso.
- Resumen marca «Revisar» un teléfono o una fecha de nacimiento que las reglas actuales no aceptan (mismas reglas de
  `esquemaEstudiante`), con «Corregir». No cambia datos por su cuenta.
- **Notas internas retiradas** (decisión del propietario): pantalla, rutas `estudiantes/{id}/notas`, controlador, servicio,
  modelo y contrato. La migración, la tabla `notas_estudiante`, sus datos y la etiqueta del historial de actividad se
  conservan. Cubierto por `NotasEstudianteRetiradasTest`. Sin migraciones nuevas.

## Límites de la evidencia

SQLite no mide concurrencia: el orden de bloqueo se corrigió por diseño. El índice único y la paginación en SQL no se probaron
en PostgreSQL. El programador solo se probó ejecutando el comando con el reloj simulado.
