# Glosario: cursos, convocatorias y cupos

Vigente desde el 05/12/2026. Contrastado con `app/Models/{Curso,Convocatoria}.php`, `GestionConvocatorias`, `GestionMatriculas`
y `GestionMatriculaConPago`.

## El modelo en una línea

**Curso** (qué se enseña) → **Convocatoria** (cuándo y para cuántos) → **Matrícula** (ocupa un cupo de una convocatoria).

| Concepto | Qué guarda | Qué **no** guarda |
| --- | --- | --- |
| Curso | Nombre, código, precio, duración, modalidad sugerida, descripción, estado (`activo`, `inactivo`, `archivado`) | Fechas ni cupos |
| Convocatoria | Curso, fechas de inicio y fin, horario, modalidad, **cupos máximos y libres**, estado | Precio (lo toma del curso) |
| Matrícula | Estudiante, convocatoria (y su curso), fecha, estado (`pendiente`, `pagada`, `anulada`) y su cobro | — |

En el código y en algunas páginas públicas la convocatoria también se llama **edición** (`/edicion/{codigo}`). En el panel se dice
siempre «convocatoria».

## Estados de una convocatoria

| Estado | ¿Admite matrículas? | Pasa a |
| --- | --- | --- |
| Borrador | No | Abierta, Cancelada |
| Abierta | **Sí** | En curso, Cancelada |
| En curso | **Sí** | Cerrada, Cancelada |
| Cerrada | No (final) | — |
| Cancelada | No (final) | — |

- Al **crear** una convocatoria, la casilla «Abrir inscripciones al guardar» (marcada por defecto) la deja **Abierta**. Desmarcada,
  queda en **Borrador** y se abre después desde su ficha con «Abrir inscripciones».
- No se abre una convocatoria cuyo periodo ya terminó.
- Cerrar y cancelar exigen el permiso `convocatorias.cerrar`. No se cancela una convocatoria con matrículas vigentes.
- Los cambios automáticos por fecha (`horus:ediciones-estados`) siguen **apagados** (`EDICIONES_ESTADOS_AUTO_ENABLED=false`): el
  paso a «En curso» y a «Cerrada» se hace a mano. La pestaña «Requieren atención» señala las que conviene revisar.

## Cupos

- Los cupos **solo existen en la convocatoria** (1 a 10, `academico.cupos_maximos`). Cada matrícula vigente (`pendiente` o
  `pagada`) ocupa uno; anularla o eliminarla lo libera.
- Para matricular, el curso tiene que estar **activo** y tener al menos una convocatoria **abierta o en curso con cupo libre**. Por
  eso un curso recién creado no aparece en «Nueva matrícula» hasta que tiene una convocatoria abierta.
- El curso muestra «Cupos libres»: la suma de los cupos libres de sus convocatorias abiertas o en curso.
- Convocatoria llena: se anota a los interesados en su lista de espera o se abre la siguiente convocatoria.

### Matrículas antiguas

Las matrículas anteriores al 03/12/2026 que no tienen convocatoria siguen usando el contador del curso (`cursos.cupos_*`) al anular,
reactivar o restaurar. Ese contador ya no se edita ni se muestra en el panel.
