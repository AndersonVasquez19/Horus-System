# Auditoría de las secciones de Académico (21/12/2026)

Auditoría de lectura contra el código de Matrículas, Convocatorias, Estudiantes, Cursos (formulario), Certificados, Pagos y Reportes. Pagos y Reportes estaban completos. Lo corregido:

## Fallos

| # | Hallazgo | Corrección |
| --- | --- | --- |
| F1 | «Eliminar» un certificado anulado daba 404: el BFF no tenía `DELETE academico/certificados/{id}` en su lista blanca. | Entrada añadida en `lib/panel/operaciones-panel.ts`; prueba E2E en `certificados.spec.ts`. |
| F2 | Las matrículas históricas enlazaban a convocatorias eliminadas (404 al abrirlas). | La API marca `convocatoria.eliminada` en matrículas y en la ficha del estudiante; la web muestra el código sin enlace y con «(eliminada)» (`EnlaceConvocatoria`). |
| F3 | La lista de espera tenía backend completo y ninguna pantalla. | Retirada por completo (ver `retiro-codigo-muerto-backend.md`). La tabla se conserva sin uso. |

## Botones y filtros nuevos

- **Matricular desde una convocatoria:** botón en su ficha y en el menú de fila (abierta/en curso con cupo, permiso `matriculas.crear`). `/matriculas/nueva?convocatoria=<uuid>` abre el alta con curso y convocatoria elegidos (`pre_convocatoria`).
- **Nueva matrícula** en la pestaña Matrículas de la ficha del estudiante (activo y no eliminado).
- **Menú de fila de Matrículas:** «Registrar pago» (lleva a la sección de pagos de la ficha) y «Emitir certificado» (misma lógica que la ficha, ahora en el gancho `useEmisionCertificado`).
- **Matrículas:** rango de fechas de matrícula (`desde`/`hasta`, también en la exportación) y selector de orden. El filtro «Estado de pago» pasó a llamarse «Estado del cobro» para distinguirlo de las pestañas por estado de matrícula.
- **Estudiantes:** vistas Todos / Activos / Inactivos / Ocultos (antiguos) y selector de orden.
- **Formulario de curso:** «Híbrido» solo se ofrece si el curso ya lo tiene; el texto de ayuda de «Horario» deja claro que es un resumen (el campo sigue siendo obligatorio: lo usan la web pública y los PDF).

## No incluido

Filtro visible de Curso y exportación PDF en Matrículas (el filtro por convocatoria ya acota por edición y curso); pestañas distintas para eliminados de Matrículas se mantienen. Sin migraciones.
