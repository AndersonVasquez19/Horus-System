---
version: 1
slug: "apps-web-src-app-admin-admin"
primary_target: "apps/web/src/app/(admin)/admin"
related_targets: ["apps/web/src/app/(acceso)"]
---

# Panel administrativo Horus (/admin) y acceso

**Modo:** Operate. **Construcción:** desde el código (no hay generación de imágenes). **Alcance:** todas las rutas bajo `/admin` y las páginas de `(acceso)`. La web pública queda fuera.

**Audiencia y tarea:** el personal de Horus Group (`admin`, `coordinador`, `secretaria`) trabaja aquí cada día: matricula, cobra, abre convocatorias, emite certificados y atiende reclamaciones. Necesita saber en segundos qué está pendiente y llegar a ello con uno o dos clics.

**Restricciones:**
- La API, los permisos y los contratos de `apps/api` no cambian.
- Se conservan los nombres accesibles que usan las pruebas e2e.
- axe sin violaciones serias ni críticas.
- Sin modo oscuro activo; los tokens quedan preparados para él.

**Referencia de calidad:** `.impeccable/reference/fintrack-referencia.png`, que el propietario aportó como dirección.

## Direction contract

**THESIS:** la oficina académica como un tablero de cupos. Cada convocatoria se lee de un vistazo como asientos ocupados frente a libres, y todo lo pendiente (cobros vencidos, reclamaciones por vencer, matrículas por confirmar) sale al frente antes que cualquier lista. Se rechaza el panel oscuro con tarjetas genéricas e íconos sueltos que hay hoy.

**OWN-WORLD:**
- **Fondo y estructura:** fondo gris frío muy claro, superficies blancas con borde fino y sombra suave con desplazamiento, barra lateral en un gris un poco más frío que el contenido.
- **Color:** el primario es el azul tinta de Horus (#1B4469 → #0B2340), que se reserva para la acción principal, la selección y el foco. El oro aparece solo en un detalle de marca, nunca en controles.
- **Estados:** etiquetas con fondo tintado y texto oscuro del mismo tono (verde para pagado y emitido, ámbar para pendiente y por vencer, rojo para vencido y anulado, violeta para en curso, gris para archivado).
- **Tipografía:** Geist para todo, con escala fija de 1.2 y cifras tabulares en montos, DNI y fechas. Geist Mono solo para códigos (comprobantes, libro).
- **Formas y controles:** radio de 10 px en las tarjetas y de 8 px en los controles. Los íconos son lucide con trazo de 1.75.

**STORY:** quien entra ve primero lo que le toca hoy, entiende el estado de cada convocatoria por sus cupos, filtra y actúa desde la fila (menú «⋯») o desde la acción principal de la barra superior, sin perder el contexto.

**FIRST VIEWPORT:**
- **Izquierda:** barra lateral de 248 px con la marca Horus, grupos (Inicio; Académico: Matrículas, Convocatorias, Cursos, Estudiantes, Certificados; Gestión: Reportes, Reclamaciones, Asistente; Administración: Usuarios, Roles, Auditoría, Respaldo), contadores a la derecha de cada ítem y el usuario al pie.
- **Arriba:** barra superior con migas de pan, búsqueda ⌘K al centro y, a la derecha, la campana y el botón primario «Nueva matrícula».
- **Cuerpo:** título «Resumen académico» con el periodo y, debajo, tres tarjetas KPI (Matrículas del mes con su historia mensual, Por cobrar con el monto y el % vencido, Convocatorias abiertas con la ocupación total).
- **Debajo de las KPI:** el tablero por estado de convocatoria (Abiertas, En curso, Por cerrar), con tarjetas que muestran el curso, las fechas y la rejilla de cupos.

**SIGNATURE:** la rejilla de cupos, donde cada asiento es un punto (lleno = matriculado, contorno = libre, ámbar = pendiente de pago). Aparece en la tarjeta KPI, en las tarjetas del tablero y en el detalle de la convocatoria. **Movimiento:** 150–200 ms con salida exponencial, solo para comunicar estado (abrir menús y paneles, cambiar de fila); sin animaciones de carga orquestadas.

**FORM:** el estándar de categoría ejecutado tal cual, a nivel de los mejores tableros SaaS. seed: none (pinned) — «encontre una idea de diseño para el panel administrativo junto con esa fuente de letra, dashboard elegante» (imagen de referencia fintrack + Geist).

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
