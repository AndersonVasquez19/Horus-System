# Sprint 08: reglas de negocio de matrículas

28 de octubre de 2026. Alcance exclusivo: escrituras administrativas de matrícula, pruebas SQLite en memoria y documentación. Sin commits, push, despliegue, cambios de infraestructura, credenciales, `.env.example`, stashes, Resend ni los módulos Docentes, Sesiones y Certificados. PostgreSQL S7 continúa suspendido.

## Actualización del 05/12/2026

Un solo modelo de cupos: **Curso** (qué se enseña) → **Convocatoria** (fechas, horario, **cupos**, estado) → **Matrícula** (ocupa
un cupo de una convocatoria `abierta` o `en_curso`). Ver el [glosario](horus-academic/12-glosario-cursos-convocatorias.md).

- **Matrícula con pago** (`POST academico/matriculas/con-pago`): ahora exige `convocatoria`, como el alta sin pago. Antes aceptaba
  solo `curso_id` y descontaba el cupo del curso, lo que contradecía la regla del 03/12. El `curso_id`, si llega, debe ser el de la
  convocatoria. Pruebas: `MatriculaConPagoTest` («exige convocatoria…» y «ocupa el cupo de la convocatoria, no el del curso»).
- **Cupos del curso retirados del uso funcional:** `StoreCursoRequest` y `UpdateCursoRequest` ya no aceptan `cupos_maximos`; si un
  cliente lo envía se ignora. `GestionCursos::crear()` fija el contador heredado al tope configurado y `actualizar()` no lo toca. Las
  columnas `cursos.cupos_*` se conservan solo para las matrículas antiguas sin convocatoria, que siguen liberando y recuperando ese
  cupo al anular, reactivar o restaurar (sin cambios en `GestionMatriculas` ni en el protocolo de bloqueo).
- **API de cursos:** el resumen trae `convocatorias_abiertas` y `cupos_libres` (de las convocatorias matriculables, sin N+1) en
  lugar de `cupos_maximos` y `cupos_disponibles`. `con_cupos` filtra por convocatorias y el orden `cupos_libres` (alias
  `cupos_disponibles`) también. Una sola definición: `Curso::filtroConvocatoriaMatriculable()`, que reutiliza `OpcionesMatricula`.
- **Tablero:** se retiraron los indicadores `cupos_disponibles` y `cupos_maximos` sumados de los cursos; queda el bloque por convocatoria.
- **Detalle de matrícula:** `curso_cupos_disponibles` solo se informa para matrículas sin convocatoria.
- **Convocatorias:** el alta admite `abrir` (booleano, solo `POST`): nace `abierta` si el periodo no terminó; sin él, `borrador`.
  La auditoría `convocatoria_creada` registra el estado inicial. El panel lo ofrece marcado por defecto.

## Actualización del 03/12/2026

Convocatoria obligatoria en las altas (commit `6fc15a55`): `StoreMatriculaRequest` exige `convocatoria` y el cupo de una matrícula
nueva sale de su convocatoria, no del curso. La matriz de elegibilidad y el protocolo de bloqueo no cambian; las matrículas
históricas sin convocatoria conservan el cupo del curso al anular, reactivar o restaurar. Las pruebas se adaptaron sin relajar
ninguna regla (`MatriculaOperationsTest`, `AuditoriaMatriculasTest`, `BackendRobustnessTest`, `AdminMatriculaTest`); el invariante
de cupo del curso cuenta ahora solo las matrículas vigentes sin convocatoria.

## Actualización del 30/11/2026

Reglas añadidas en la auditoría de las secciones académicas ([detalle](auditoria-secciones-academicas-2026-11.md)); no cambian la
matriz de elegibilidad ni el protocolo de bloqueo:

- `fecha_matricula`: al crear y al editar, entre 2020 y hoy y nunca posterior al `fecha_fin` de su edición.
- Matrícula con pago: 422 si `curso_id` no es el curso de la edición.
- Al editar una matrícula con edición no se cambia el curso (el servidor ya lo rechazaba; ahora la interfaz lo bloquea).
- `POST matriculas/{id}/encuesta` exige `matriculas.editar`.

## Contratos reales y reglas finales

Fuentes: `routes/web.php`, `MatriculaController`, `StoreMatriculaRequest`, `UpdateMatriculaRequest`, los tres modelos con SoftDeletes, `RolesAndPermissionsSeeder`, la restricción `matriculas_vigente_unica` y la matriz documentada en el Sprint 07.

Una matrícula ocupa cupo si no está eliminada y su estado es `pendiente` o `pagada`. No existe un endpoint API de matrículas: traslado y reactivación siguen siendo variantes del PUT administrativo. No se agregan rutas, estados ni permisos. Las solicitudes JSON conservan errores de validación 422 y el formulario web conserva sus redirecciones y errores de sesión.

| Operación | Regla final | Cupos disponibles |
| --- | --- | --- |
| Crear vigente | Estudiante activo; curso activo (excluye inactivo/archivado); ambos sin eliminar; sin duplicado vigente; cupo positivo. Revalidación bajo bloqueo. | Destino −1 |
| Crear anulada | Se mantiene el contrato de relaciones activas no eliminadas, sin exigir cupo ni ausencia de matrícula vigente. Es creación histórica, no anulación de una vigente. | Sin cambio |
| Corregir datos sin nueva ocupación | Permite relaciones inactivas no eliminadas y cursos archivados; conserva validación de campos y duplicados. Incluye `pendiente` ↔ `pagada`, sin exigir cupo libre. | Sin cambio |
| Trasladar vigente | Estudiante activo y destino activo, no archivado ni eliminado; sin duplicado y con cupo. El origen puede estar inactivo, archivado o eliminado. | Origen +1 y destino −1, atómicos |
| Trasladar anulada o trasladar y anular | Se mantiene la corrección histórica con relaciones no eliminadas, aunque estén inactivas/archivadas. Si anula una vigente exige además `matriculas.anular`. | Destino no consume; origen +1 solo desde vigente |
| Anular | PATCH exige `matriculas.anular`; PUT exige además editar. PATCH permite relaciones eliminadas para cerrar historial. Repetir no libera dos veces. | +1 solo desde vigente |
| Reactivar `anulada` → `pendiente/pagada` | Estudiante y curso activos no eliminados; sin duplicado y con cupo. Repetir la solicitud ya vigente no consume nuevamente. | Destino −1 solo al adquirir ocupación |
| Eliminar con SoftDeletes | Conserva estado y relaciones históricas. Repetir devuelve 404. | +1 solo desde vigente |
| Restaurar vigente eliminada | Antes de restaurar exige estudiante y curso activos no eliminados, sin duplicado y cupo. Nunca restaura relaciones automáticamente. Rechazo sin cambios parciales. | −1 una vez |
| Restaurar anulada eliminada | Recupera historial conservando `anulada`, incluso con relaciones eliminadas, destino lleno o matrícula vigente duplicada. No restaura relaciones ni cambia el estado. Repetir devuelve 404. | Sin cambio |

## Diferencias respecto al Sprint 07

Antes, traslado con nueva ocupación, reactivación y restauración vigente admitían relaciones inactivas y cursos archivados; la restauración vigente también admitía relaciones eliminadas. Ahora esas adquisiciones exigen relaciones activas no eliminadas dentro de la transacción. Esta es la concreción de las decisiones de elegibilidad que el Sprint 07 dejó pendientes, autorizada por las reglas del Sprint 08.

Las reglas amplias «sin duplicados/cupo disponible en toda creación» y «activos en todo traslado» entrarían en conflicto con operaciones históricas documentadas. Se preservan las excepciones de creación anulada, traslado sin ocupación de destino y restauración anulada. No se impone silenciosamente una restricción sobre esas operaciones legítimas. Cambiar estas excepciones requiere una decisión funcional posterior.

También se conserva la posibilidad de cambiar solo `estudiante_id` en una matrícula vigente sin cambiar curso ni ocupación: exige relación no eliminada y ausencia de duplicado, pero no actividad. Restringir esa corrección requiere definir la diferencia entre corregir una relación histórica y reasignar una matrícula a otra persona. No se inventa una operación nueva.

## Transacciones y bloqueos

Todas las escrituras de matrícula mantienen transacción. El protocolo de bloqueo pasa a ser: cursos afectados ordenados por id, estudiantes afectados ordenados por id y finalmente matrícula. Creación bloquea curso y estudiante antes de insertar. Edición, anulación, eliminación y restauración comparten descubrimiento de relaciones y relectura de la matrícula bloqueada.

La lectura inicial de matrícula solo descubre qué relaciones bloquear. Si curso o estudiante cambian antes de obtener el bloqueo de matrícula, se devuelve validación y la transacción revierte, sin escribir sobre relaciones que no fueron bloqueadas ni reintentar automáticamente. Estado y ocupación se calculan con la matrícula bloqueada, conservando las regresiones del binding obsoleto del Sprint 07. Las relecturas posteriores solo vuelven a consultar relaciones ya bloqueadas.

Los contadores solo se modifican después de comprobar permisos, relaciones, duplicado y cupo. Las excepciones posteriores al cambio de contadores revierten todo. Se mantiene el índice único vigente y los CHECK existentes; no se crean migraciones. No se añaden notificaciones ni se cambia el mecanismo de bienvenida existente.

## Pruebas y límites

`tests/Feature/MatriculaOperationsTest.php` amplía la matriz previa con elegibilidad por operación, relaciones activas/inactivas/archivadas/eliminadas, correcciones históricas sin cupos libres, cambios de elegibilidad después de validar, rollback de traslado de una vigente, traslado desde origen no disponible y restauración anulada con relaciones eliminadas, cupo agotado y duplicado vigente. Conserva pruebas de repetición, permisos, errores y comparación del contador contra el número real de matrículas vigentes.

La prueba de relaciones cambiadas durante el descubrimiento de bloqueos introduce una intercalación determinista en una sola conexión SQLite y verifica rechazo y rollback. No demuestra exclusión mutua, ausencia de deadlocks ni concurrencia real PostgreSQL. No se ejecuta el perfil PostgreSQL ni se conecta a `horus_group`.

Los procesos de validación fijan `APP_ENV=testing`, `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`, `DB_URL` vacío, `MATRICULA_MAIL_ENABLED=false` y `MAIL_MAILER=array`. Las migraciones de RefreshDatabase solo se ejecutan en SQLite desechable. Los casos de operaciones bloquean HTTP no simulado y comprueban que no se envía nada.

| Comprobación | Resultado |
| --- | --- |
| PHPUnit con `phpunit.xml`, `tests/Feature/MatriculaOperationsTest.php --no-progress` | 110 pruebas y 1107 aserciones aprobadas, 13,185 s |
| PHPUnit con `phpunit.xml --no-progress`, suite completa | 667 pruebas y 3925 aserciones aprobadas, 80,333 s; incluye las 617 previas con expectativas de elegibilidad actualizadas y 50 casos adicionales |
| `php vendor/phpstan/phpstan/phpstan analyse --no-progress` | Sin errores en el alcance configurado: `app/Support` y `app/Services`, nivel 5. No equivale a analizar el controlador completo. |
| `php vendor/laravel/pint/builds/pint --test app/Http/Controllers/Admin/MatriculaController.php tests/Feature/MatriculaOperationsTest.php` | Aprobado para ambos archivos PHP modificados |
| `php vendor/laravel/pint/builds/pint --test` | Falla en archivos ajenos al sprint, principalmente por finales de línea y formato preexistente; no se modifican esos archivos |
| `git diff --check` | Aprobado; Git avisa sobre futura conversión LF/CRLF, sin errores de espacios |
| Build frontend | No corresponde: sin cambios de Blade, JavaScript ni CSS |

## Archivos y seguimiento

- `app/Http/Controllers/Admin/MatriculaController.php`: elegibilidad transaccional y protocolo de bloqueo.
- `tests/Feature/MatriculaOperationsTest.php`: nuevas regresiones y actualización de expectativas de elegibilidad.
- `docs/sprint-08-reglas-matriculas.md`: reglas, excepciones, evidencia y límites del sprint.

Pendiente funcional: decidir si las excepciones históricas deben restringirse y definir el cambio exclusivo de estudiante; hasta entonces se conserva su contrato. Próxima tarea funcional recomendada: definir y probar un contrato específico de corrección de estudiante en una matrícula existente, distinguiendo error administrativo y reasignación, antes de cambiar validaciones o permisos. La verificación concurrente real permanece como trabajo separado, sujeto a autorización PostgreSQL; no implica reanudar S7.

## Nota 05/12/2026: estado visible único

En el panel solo se muestra el estado de cobro (o «Anulada»). Editar una matrícula ya no cambia su `estado`: la anulación se
hace con la acción «Anular matrícula». Las reglas del backend de esta página no cambian. Ver `docs/simplificacion-2026-12.md`.
