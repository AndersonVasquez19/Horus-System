# Retiro de código muerto del backend

21 de diciembre de 2026, America/Lima. Auditoría de `apps/api` por código sin consumidor y pruebas inservibles. No hay migraciones ni cambios en bases de datos: las tablas conservan su contenido.

## Retirado

| Elemento | Motivo |
| --- | --- |
| **Matrícula masiva por convenio** (`MatriculaMasiva`, `MatriculaMasivaController`, `LectorPlanilla`, 3 rutas, 3 entradas OpenAPI, `MatriculaMasivaTest`) | La pantalla se retiró en los refactors `94cabedf` y `0f2ff4ea`; `apps/web` no llama a ningún endpoint. `LectorPlanilla` solo lo usaba esta función (la importación de estudiantes ya se había retirado). |
| **Emisión de certificados en lote** (`CertificadoController::emitirLote`, `GestionCertificados::emitirLoteEdicion`, ruta `certificados/emitir-lote`, entrada OpenAPI, 2 pruebas) | Sin pantalla. La emisión individual y `ElegibilidadCertificado` se conservan. |
| `SystemSetting::setValue()`, constantes `ObligacionPago::PLANES`, `GestionPagos::MAX_CENTIMOS`, `MatriculaNotificationService::HELD_BEFORE_POLICY`, regla `App\Rules\TelefonoPeru` | Sin lectores fuera de su propia prueba. |
| Modelos `ProcesoInterno` y `SeguimientoCobranza` | Módulos retirados; solo los tocaban sus pruebas de retiro, que ahora leen la tabla con `DB::table`. Las tablas siguen en la base. La etiqueta `SeguimientoCobranza` de `PresentadorAuditoria` se conserva para las filas históricas del registro de auditoría. |
| `tests/benchmarks/` (`BackendQueriesBenchmarkTest`, `report-excel.php`) | Fallaba desde el retiro de Blade (usaba la ruta `admin.estudiantes.index`) y estaba fuera de las suites. |
| **Lista de espera** (`ListaEsperaController`, `GestionListaEspera`, modelo `ListaEspera`, 3 rutas, 2 entradas OpenAPI, `ListaEsperaTest`, aviso diario `recordatorio_espera` y el 409 de «Eliminar convocatoria») — 21/12/2026, auditoría de Académico | Nunca tuvo pantalla en `apps/web`: nadie podía llenarla. La tabla `lista_espera` y la migración `000102` se conservan sin uso (borrarla exige migración con autorización); `PurgaEstudiante` sigue vaciándola. Las notificaciones `recordatorio_espera` ya emitidas conservan su etiqueta. |

Se conservan `matriculas.crear` y `certificados.emitir`, que usan el resto de acciones.

## Revisado y conservado a propósito

- `GestionReclamaciones::registrarRespaldo()` (hoja del libro físico): sin ruta, pero lo cubre la prueba de concurrencia del perfil PostgreSQL protegido y existen datos con canal `respaldo`.
- `HorusAdvisorClient::validarCatalogo()` y `FiltroPrivacidadChat::esSeguro()`: pertenecen al contrato del Advisor y a la barrera de privacidad del chat.
- `ProcesosInternosSeeder`: nombre histórico, hoy solo crea avisos de ejemplo.
- Pruebas `Retiro*` y `PermisosRetirados*`: verifican las migraciones de retiro.
- Pruebas PostgreSQL saltadas por «migración 000039/000040 no aprobada»: esas migraciones ya existen; no se tocan sin autorización del perfil protegido.
- En `apps/web` quedan sin uso `MAX_PLANILLA` y la rama `planilla` de `bff.ts`/`operaciones-panel.ts`; no se tocan (zona protegida).
