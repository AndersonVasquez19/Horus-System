---
name: Horus Group · Panel administrativo
description: Tablero claro y sobrio para la gestión académica interna de Horus Group SRL (/admin y acceso).
colors:
  primary: "#1b4469"
  primary-hover: "#133354"
  primary-soft: "#eaf1f8"
  ring: "#346a9e"
  brand-gold: "#c9a24b"
  background: "#f4f6f9"
  card: "#ffffff"
  sidebar: "#e4ecf5"
  muted: "#f1f4f8"
  accent: "#eef2f7"
  foreground: "#0f1b2d"
  muted-foreground: "#4a5a70"
  subtle-foreground: "#5f6e83"
  border: "#e2e7ee"
  border-strong: "#cbd4df"
  input: "#8792a3"
  success-bg: "#ecf8f1"
  success-fg: "#146c3a"
  success-solid: "#1f9d55"
  warning-bg: "#fff6e5"
  warning-fg: "#8a4b05"
  warning-solid: "#e0950f"
  danger-bg: "#fdf0ef"
  danger-fg: "#a8251a"
  danger-solid: "#c9342a"
  info-bg: "#edf4fd"
  info-fg: "#1d4f9e"
  progress-bg: "#f3f0fd"
  progress-fg: "#5b32b8"
  neutral-bg: "#f1f4f8"
  neutral-fg: "#46546a"
typography:
  headline:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 2rem
    letterSpacing: "-0.015em"
  figure:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 2.25rem
    letterSpacing: "-0.02em"
    fontFeature: "tnum"
  title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5rem
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.25rem
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1rem
  micro:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1rem
  code:
    fontFamily: "Geist Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1rem
rounded:
  control: "8px"
  card: "10px"
  panel: "14px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.card}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-outline:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    height: "36px"
  button-outline-hover:
    backgroundColor: "{colors.accent}"
  button-ghost:
    textColor: "{colors.muted-foreground}"
    rounded: "{rounded.control}"
    height: "36px"
  input:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
  card:
    backgroundColor: "{colors.card}"
    rounded: "{rounded.card}"
    padding: "20px"
  badge-success:
    backgroundColor: "{colors.success-bg}"
    textColor: "{colors.success-fg}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  badge-warning:
    backgroundColor: "{colors.warning-bg}"
    textColor: "{colors.warning-fg}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  badge-danger:
    backgroundColor: "{colors.danger-bg}"
    textColor: "{colors.danger-fg}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  nav-item-active:
    backgroundColor: "{colors.card}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.control}"
  sidebar:
    backgroundColor: "{colors.sidebar}"
    width: "256px"
---

# Design System: Horus Group · Panel administrativo

> Alcance: el panel `/admin` y las páginas de acceso (`/login`, `/registro`, `/recuperar-contrasena`, `/restablecer-contrasena`) de `apps/web`. La web pública tiene su propio lenguaje visual y queda fuera de este documento. Fuente normativa de los valores: `apps/web/src/styles/panel.css`.

## Overview

**Creative North Star: "El tablero de cupos"**

La oficina académica leída de un vistazo. Quien entra ve primero lo que le toca hoy (cobros vencidos, reclamaciones por vencer, matrículas por confirmar) y entiende cada convocatoria por sus asientos ocupados frente a libres, antes que por cualquier lista. Es una herramienta de trabajo diario para el personal de Horus (admin, coordinación y secretaría), así que la expresión vive en la precisión, no en el adorno.

El mundo es el de un tablero SaaS claro y sobrio, ejecutado con el estándar de la categoría: fondo gris frío muy claro, superficies blancas con borde fino y sombra apenas perceptible, una barra lateral en «Azul niebla», un tinte claro del azul tinta que la separa del contenido sin pesar. El azul tinta de Horus manda en la acción principal, la selección y el foco; el oro aparece solo como firma de marca. Se rechazó expresamente el panel anterior: oscuro, con tarjetas genéricas e íconos sueltos en cada fila.

La densidad es de oficina: filas de tabla de 56 px, controles de 36 px y texto de cuerpo de 14 px, con aire suficiente para leer sin fatiga durante una jornada.

**Key Characteristics:**
- Claro, frío y quieto; nada compite con el dato.
- Un solo azul de acción; los estados hablan con fondos tintados, no con colores puros.
- Geist en todo, con cifras tabulares en montos, DNI y fechas.
- La rejilla de cupos como firma recurrente.
- Las acciones de una fila viven en su menú «⋯»; la acción principal de la página, en su cabecera.

## Colors

Neutros fríos con un único azul de acción, un oro de firma y cinco familias de estado de fondo tintado.

### Primary
- **Azul tinta Horus** (#1b4469): botón principal, enlace activo, selección y casilla marcada. Al pasar el cursor, **Tinta profunda** (#133354). Su versión **Velo tinta** (#eaf1f8) marca la selección y los contadores de la pestaña activa.
- **Azul foco** (#346a9e): contorno de foco de teclado, 2 px con 2 px de separación, en todo control.

### Secondary
- **Oro Horus** (#c9a24b): solo detalle de marca (la regla de la columna de acceso). Nunca en controles, texto ni estados.

### Neutral
- **Niebla fría** (#f4f6f9): fondo de página.
- **Papel** (#ffffff): tarjetas, tablas, diálogos y menús.
- **Riel «Azul niebla»** (#e4ecf5): barra lateral y columna de marca del acceso. Acompañan: borde #d3dfec, hover #d6e2ef, texto #3f5068 (6,9:1), títulos de grupo #2b5580 (6,5:1) e íconos #4f6584.
- **Tinta de texto** (#0f1b2d): texto principal (17,3:1).
- **Pizarra** (#4a5a70): texto secundario y descripciones (6,2:1).
- **Pizarra clara** (#5f6e83): placeholders y metadatos menores (4,6:1 sobre el riel).
- **Filo** (#e2e7ee): bordes de tarjeta y separadores. **Filo marcado** (#cbd4df): bordes de botones secundarios y barras de desplazamiento.
- **Contorno de control** (#8792a3): borde de campos (3,1:1, WCAG 1.4.11).

### Estados
Cada familia trae fondo, texto y borde del mismo tono, más un sólido para barras y puntos: **éxito** (pagado, emitido, activo), **aviso** (pendiente, por vencer), **peligro** (vencido, anulado, error), **info** (abierta, nuevo), **progreso** violeta (en curso) y **neutro** (archivado, borrador). El texto de cada estado supera 5,9:1 sobre su fondo. La traducción de cada estado de dominio a su tono está en un solo registro (`lib/panel/estados.ts`).

### Named Rules
**The One Blue Rule.** El azul tinta es la única tinta de acción. Si dos botones de una pantalla son azules, uno de ellos sobra.

**The Gold Signature Rule.** El oro es firma, no interfaz: una regla, un detalle de logotipo. Jamás un botón, un estado ni un texto.

**The Tinted State Rule.** Un estado se pinta con fondo tintado y texto oscuro del mismo tono, acompañado por un punto sólido. Nunca texto de color sobre blanco ni fondos saturados.

## Typography

**Body Font:** Geist (con ui-sans-serif, system-ui)
**Label/Mono Font:** Geist Mono (con ui-monospace), solo para códigos

**Character:** una sola familia neutra y precisa, en una escala fija de razón 1,2. La jerarquía la dan el peso y el tamaño, no un cambio de familia.

### Hierarchy
- **Headline** (600, 1,5 rem, interlineado 2 rem, −0,015 em): el H1 de cada página, en `CabeceraPagina`.
- **Figure** (600, 1,875 rem, −0,02 em, cifras tabulares): el valor de las tarjetas KPI.
- **Title** (600, 1 rem): títulos de sección y de tarjeta (`Seccion`).
- **Body** (400, 0,875 rem, 1,25 rem): texto, celdas de tabla, campos y botones.
- **Label** (500, 0,75 rem): etiquetas de estado, metadatos y ayudas de campo.
- **Micro** (500, 0,6875 rem): contadores de la barra lateral y notas de gráfico.
- **Code** (Geist Mono, 0,75 rem): códigos de comprobante, de certificado, del libro de reclamaciones y referencias de error.

### Named Rules
**The Tabular Figures Rule.** Montos, DNI, fechas, cupos y contadores llevan cifras tabulares (`tabular`), para que las columnas se alineen sin esfuerzo.

**The Mono Is For Codes Rule.** Geist Mono solo para identificadores que se copian o se dictan. Un teléfono o una fecha no son un código.

## Layout

- **Estructura:** barra lateral fija de 256 px (64 px plegada, con la preferencia en la cookie `horus_panel_barra`), barra superior con la sección actual, la búsqueda ⌘K, la campana y el menú de cuenta, y el contenido en `<main id="contenido-panel">`.
- **Móvil (debajo de `lg`):** la barra lateral pasa a un panel deslizante (`Sheet`). Las tablas se convierten en tarjetas, con la columna principal como título.
- **Página tipo:** cabecera (migas, H1, descripción y una acción principal) → cifras (tarjetas KPI en rejilla de 2 a 4 columnas) → barra de filtros con fichas quitables → tabla o tablero → paginación «1–20 de 25».
- **Ritmo:** múltiplos de 4 px. Separación de 16 px dentro de una tarjeta y de 24 px entre bloques.
- **Acceso:** dos columnas desde `lg`, con la columna de marca en el riel y el formulario en una tarjeta; en móvil, una cabecera compacta sobre la tarjeta.

## Elevation & Depth

Plano por capas tonales: la profundidad la dan el fondo frío, el papel blanco y el borde fino. Hay solo dos sombras.

### Shadow Vocabulary
- **Reposo de tarjeta** (`box-shadow: 0 1px 2px 0 rgb(15 27 45 / 0.05)`): tarjetas, tablas y botones con fondo. Apenas se percibe; separa el papel del fondo.
- **Elevada** (`box-shadow: 0 2px 6px -2px rgb(15 27 45 / 0.08), 0 10px 28px -8px rgb(15 27 45 / 0.16)`): solo lo que flota sobre el contenido: menús, la paleta ⌘K, popovers, listas emergentes y diálogos.

### Named Rules
**The Float Only Rule.** La sombra elevada es para lo que se superpone. Una tarjeta en el flujo de la página nunca la usa.

## Shapes

Esquinas suavemente redondeadas y constantes: 8 px en controles (botones, campos, menús, chips de filtro), 10 px en tarjetas y tablas, 14 px en superficies grandes (diálogos, burbujas del probador del asistente). Las etiquetas de estado y los contadores son píldoras. Los bordes son de 1 px; los separadores internos usan el filo claro. Los íconos son lucide, con trazo de 1,75 y 16 px por defecto.

## Components

### Buttons
Contenidos y firmes.
- **Shape:** esquinas de control (8 px), 36 px de alto (32 px en `sm`, 40 px en `lg`).
- **Primary:** azul tinta con texto blanco y sombra de reposo; al pasar el cursor, tinta profunda.
- **Outline:** papel con filo marcado; al pasar el cursor, fondo de acento.
- **Ghost:** texto pizarra sin fondo; en barras de herramientas y menús.
- **Destructive:** rojo sólido, solo para la confirmación final de una acción irreversible.
- **Focus:** contorno azul foco de 2 px con 2 px de separación. Mientras carga (`Boton` con `cargando`), un giro en el lugar del ícono, el botón deshabilitado y `aria-busy`.

### Chips
- **Etiquetas de estado** (`EtiquetaEstado`, `EtiquetaTono`): píldora de fondo tintado, texto de 12 px y un punto sólido de 6 px del mismo tono.
- **Filtros aplicados:** fichas quitables bajo la barra de filtros; cada una lleva su propio enlace para quitarla.

### Cards / Containers
- **Corner Style:** 10 px.
- **Background:** papel sobre niebla fría.
- **Shadow Strategy:** reposo de tarjeta (ver Elevation & Depth).
- **Border:** 1 px de filo.
- **Internal Padding:** 20 px. Las secciones (`Seccion`) llevan título de 16 px y una acción opcional a la derecha.

### Inputs / Fields
- **Style:** papel, borde de contorno de control, 8 px de radio, 12 px de relleno horizontal y una sombra mínima.
- **Focus:** el borde y el contorno pasan a azul foco.
- **Error / Disabled:** borde rojo sólido y mensaje de error enlazado por `aria-describedby`; el error se borra en cuanto la persona edita el campo. Deshabilitado: opacidad del 60 %.

### Navigation
- **Barra lateral:** grupos con título en micro, mayúsculas, semibold y tracking 0,06em en azul tinta suave; ítems de 14 px con ícono; contador a la derecha (píldora azul tinta con texto blanco). El ítem activo es una ficha de papel con sombra de reposo sobre el riel, un filete de 3 px en azul tinta a la izquierda (no se dibuja con la barra plegada), y texto e ícono en azul tinta.
- **Pestañas:** subrayadas, de 40 px, con borde inferior azul en la activa. `PestanasEnlace` cuando cada pestaña es una URL (`aria-current="page"`) y `Pestanas` cuando cambian contenido en la misma página (`tablist`). En móvil la fila se desliza y la activa queda siempre a la vista.
- **Menú de fila «⋯»:** todas las acciones secundarias de una fila, con nombre accesible «Más acciones para …».

### Rejilla de cupos (firma)
Cada asiento es un punto: lleno = matriculado, contorno = libre, ámbar = pendiente de pago. Aparece en el tablero de inicio, en la tarjeta KPI de ocupación y en el detalle de la convocatoria. Con muchos cupos se resume en una `BarraProgreso` con el mismo código de color.

### Tarjeta KPI
Etiqueta, cifra grande tabular, detalle en pizarra y, si aplica, tendencia o sparkline. Toda la tarjeta enlaza al listado filtrado por esa cifra.

## Do's and Don'ts

### Do:
- **Do** usar los tokens semánticos (`bg-primary`, `text-muted-foreground`, `bg-warning-bg`); los valores viven en `styles/panel.css`.
- **Do** resolver cada estado de dominio con `estado(dominio, valor)` y pintarlo con `EtiquetaEstado`.
- **Do** escribir las rutas con `rutas.*` (`lib/panel/rutas.ts`), nunca a mano.
- **Do** mostrar la carga con `Skeleton` (o `EsqueletoListado`) en la forma del contenido que llega.
- **Do** usar 150 a 200 ms de transición, y solo para comunicar un cambio de estado (abrir un menú o un panel, cambiar de fila).

### Don't:
- **Don't** volver al panel oscuro con tarjetas genéricas e íconos sueltos por fila.
- **Don't** usar colores crudos de la paleta de Tailwind ni hexadecimales en los componentes.
- **Don't** poner el oro en controles, estados o texto.
- **Don't** usar la sombra elevada en tarjetas del flujo de la página.
- **Don't** usar animaciones de carga orquestadas; con movimiento reducido, todo cambio de estado es instantáneo.

---

## Web pública — Tejido cajamarquino

> Alcance: el sitio público de `apps/web` (grupo `(sitio)`: inicio, barra de navegación, pie y bloque de horario y ubicación). Es un sistema **separado** del panel descrito arriba. Sus valores viven en `apps/web/src/app/globals.css` (bloque `@theme` y clases `.listas-manta`, `.listas-fina`, `.trama-rombos`, `.subrayado-hilo`, `.hilo-tenso`, `.superficie-clara`); las fuentes se cargan en `components/layout/documento-sitio.tsx`. **No mezcles tokens de la web con los del panel** (`styles/panel.css`): el azul tinta del panel (#1b4469) y el de la web (#0A2540) son tintas distintas, el oro del panel (#c9a24b) no es el oro de la web (#C9A961), y cada raíz carga su propio documento. Registrado del código entregado el 04/12/2026 (inicio rediseñado); las páginas internas aún no se han pasado a este mundo.

Tokens normativos de la web (la cabecera YAML de este archivo pertenece al panel; estos se mantienen aparte a propósito):

```yaml
colors:
  ink: "#0A2540"          # --color-ink
  ink-light: "#153A59"    # --color-ink-light
  ink-dark: "#0A1929"     # --color-ink-dark
  gold: "#C9A961"         # --color-gold
  gold-text: "#856424"    # --color-gold-text
  gold-light: "#E8DCC4"   # --color-gold-light
  niebla: "#EEF1F5"       # --color-niebla
  hilo: "#D5DCE5"         # --color-hilo
  tinta-suave: "#44546A"  # --color-tinta-suave
  sobre-tinta: "#BFCBDA"  # --color-sobre-tinta
  white: "#FFFFFF"
typography:
  display:  { fontFamily: "Montserrat, sans-serif", fontSize: "clamp(2.4rem, 5.2vw, 4.5rem)", fontWeight: 800, lineHeight: 1.02, letterSpacing: "-0.035em" }
  headline: { fontFamily: "Montserrat, sans-serif", fontSize: "clamp(2rem, 4vw, 3rem)", fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.03em" }
  figure:   { fontFamily: "Montserrat, sans-serif", fontSize: "2.25rem", fontWeight: 800, letterSpacing: "-0.02em", fontFeature: "tnum" }
  title:    { fontFamily: "Montserrat, sans-serif", fontSize: "1.25rem", fontWeight: 700, lineHeight: 1.375 }
  body:     { fontFamily: "Poppins, sans-serif", fontSize: "1.125rem", fontWeight: 400, lineHeight: 1.625 }
  label:    { fontFamily: "Montserrat, sans-serif", fontSize: "0.875rem", fontWeight: 700, letterSpacing: "0.14em" }
  link:     { fontFamily: "Poppins, sans-serif", fontSize: "0.875rem", fontWeight: 600 }
rounded:
  sm: "4px"   # rounded-sm
  md: "6px"   # rounded-md
spacing:
  section-y: "80px"       # py-20; 112px desde lg (py-28)
  gutter: "16px / 24px / 32px"  # px-4, sm:px-6, lg:px-8
  container: "1280px"     # max-w-7xl
components:
  button-primary:       { backgroundColor: "{colors.ink}", textColor: "{colors.white}", rounded: "{rounded.md}", padding: "14px 24px" }
  button-primary-hover: { backgroundColor: "{colors.ink-light}" }
  button-outline:       { textColor: "{colors.ink}", rounded: "{rounded.md}", padding: "14px 24px" }
  button-outline-hover: { backgroundColor: "{colors.niebla}" }
  button-on-field:      { textColor: "{colors.white}", rounded: "{rounded.md}", padding: "12px 20px" }
  button-on-field-hover: { backgroundColor: "{colors.gold}", textColor: "{colors.ink-dark}" }
  card-curso:           { backgroundColor: "{colors.white}", rounded: "{rounded.md}", padding: "24px" }
  icon-button:          { rounded: "{rounded.md}", size: "44px" }
  navbar:               { backgroundColor: "{colors.ink-dark}", height: "72px" }
```

### Overview

**Creative North Star: "Tejido cajamarquino"**

La formación como una manta de Cajamarca: la página es una urdimbre de franjas azul y oro, ordenada y precisa. Las secciones alternan papel blanco, gris niebla y campos azul tinta que ocupan bandas completas; entre un campo y otro corre la franja de listas de manta, y el oro aparece como hilo (listas finas, sello tejido, subrayados, foco), nunca como relleno de superficie en reposo.

Cada sección se abre con el sello tejido (un rombo escalonado de 24 × 24 dibujado punto a punto) sobre un titular Montserrat 800 grande y apretado; el texto corre en Poppins. Las fotos reales de certificaciones y convenios van en un marco tejido (paspartú azul tinta con listas de oro arriba y abajo), sin velos ni degradados encima. El único momento de movimiento orquestado es la entrada de la portada: los hilos de oro se tensan una vez.

Se rechazó expresamente la portada de academia con foto a sangre, velo azul y botón dorado sobre una rejilla de tarjetas iguales.

**Key Characteristics:**
- Bandas completas: blanco, niebla y campo azul tinta se alternan; la franja de manta marca la entrada a cada campo azul.
- El oro es hilo, no pintura: listas de 1 a 3 px, sello, subrayado y foco.
- Montserrat 800 con tracking negativo en titulares; Poppins en el cuerpo.
- Esquinas casi rectas (4 a 6 px); sin cristal, brillos ni sombras de color.
- Un sello tejido por sección y ninguna etiqueta encima del titular.

### Colors

Dos azules tinta profundos, un oro de hilo y neutros fríos; el contraste se resuelve por superficie, no por tono.

#### Primary
- **Azul tinta** (`ink`): campos azules de sección (Capacitaciones, Cierre), botón principal sobre fondo claro, titulares y texto fuerte sobre claro, paspartú de los marcos tejidos. Al pasar el cursor, **Tinta media** (`ink-light`).
- **Azul noche** (`ink-dark`): barra de navegación, pie, banda de cifras de la portada, sección de convenios y fondo de las franjas de manta.

#### Secondary
- **Oro hilo** (`gold`): listas de manta y listas finas, sello sobre campo azul, subrayado del titular y de los enlaces, flecha del botón principal, borde de los botones sobre campo azul, filete del enlace activo y anillo de foco sobre campo azul. Sobre campo azul también colorea rótulos de lista, siglas y numerales de los pasos (6,9:1 sobre tinta; 7,9:1 sobre noche).
- **Oro texto** (`gold-text`): la única versión del oro que puede ir como texto sobre blanco (siglas en el detalle del convenio, 5,5:1).
- **Oro claro** (`gold-light`): solo el hover del botón blanco del cierre.

#### Neutral
- **Papel** (`white`): superficie clara principal y tarjetas.
- **Gris niebla** (`niebla`): secciones claras alternas, hover de botones contorneados, caja de beneficios del diálogo.
- **Hilo gris** (`hilo`): bordes de tarjeta, separadores de filas en fondo claro, armazón de carga.
- **Tinta suave** (`tinta-suave`): párrafos y metadatos sobre claro (7,7:1 sobre blanco; 6,8:1 sobre niebla).
- **Sobre tinta** (`sobre-tinta`): párrafos y etiquetas sobre campo azul (más de 9:1).

#### Named Rules
**The Thread Not Paint Rule.** El oro corre como hilo: listas, sello, subrayado, foco, borde. Ninguna superficie en reposo se rellena de oro; el relleno de oro solo aparece como respuesta al cursor (botón sobre campo azul) o en el enlace activo de Reclamaciones.

**The Gold Text On Light Rule.** Sobre blanco o niebla, el oro como texto es siempre `gold-text`, nunca `gold`.

**The Full Band Rule.** Un campo azul ocupa todo el ancho y entra con la franja de manta (`FranjaManta`); nunca es una tarjeta azul flotando sobre fondo claro.

### Typography

**Display Font:** Montserrat (500 a 800; `--font-heading`)
**Body Font:** Poppins (300 a 700; `--font-sans`)

**Character:** Montserrat extrabold, grande y apretado, da la voz de cartel de los titulares; Poppins, redonda y abierta, sostiene la lectura en celular.

#### Hierarchy
- **Display** (800, `clamp(2.4rem, 5.2vw, 4.5rem)`, 1,02, −0,035 em): el H1 de la portada, con `text-balance`. El H2 del cierre usa la misma voz a `clamp(2.25rem, 5vw, 4rem)`.
- **Headline** (800, `clamp(2rem, 4vw, 3rem)`, 1,05, −0,03 em): todo H2 de sección (`EncabezadoSeccion` y sus equivalentes en línea).
- **Figure** (800, 1,875 rem a 2,25 rem desde `sm`, −0,02 em, cifras tabulares): las cuatro cifras de la banda de la portada.
- **Title** (700, 1,125 a 1,5 rem, interlineado ajustado): títulos de tarjeta, de área (800, hasta 2,25 rem en el paño grande), de programa y de paso.
- **Body** (400, 1 rem; 1,125 rem desde `sm`; interlineado 1,625): párrafos, con medida de 50 a 62 ch.
- **Label** (Montserrat 700, 0,875 rem, mayúsculas, tracking 0,14 em): rótulo de una lista o bloque de datos (convenios, horario, dirección, cómo inscribirte, columnas del pie). Siempre encabeza la lista; nunca va encima de otro titular.
- **Link** (Poppins 600, 0,875 a 0,95 rem): enlaces de texto con subrayado de oro.

#### Named Rules
**The No Kicker Rule.** El titular de una sección no lleva etiqueta encima: su lugar lo ocupa el sello tejido.

**The Tabular Figures Rule.** Cifras de la portada, rango del carrusel, numerales de pasos, horarios y RUC llevan cifras tabulares.

### Layout

- **Contenedor:** 1280 px (`max-w-7xl`) centrado, con márgenes de 16, 24 y 32 px (`px-4`, `sm:px-6`, `lg:px-8`).
- **Retícula:** 12 columnas desde `lg`; las secciones se reparten 7/5, 5/7 o 6/6. Debajo de `lg` todo se apila en una columna.
- **Ritmo vertical:** cada sección mide 80 px arriba y abajo (112 px desde `lg`); 48 a 64 px entre el encabezado y su contenido. Los valores siguen múltiplos de 4 px (14, 28 y 36 px aparecen en botones y márgenes), no una retícula estricta de 8 px.
- **Secuencia de superficies del inicio:** blanco (portada) → noche (banda de cifras) → niebla → blanco → niebla → tinta (Capacitaciones) → blanco → niebla → noche (Convenios) → blanco (Horario) → tinta (Cierre) → noche (pie).
- **Listas en filas, no rejillas de tarjetas:** convenios, programas, beneficios, horario y pasos se escriben como filas separadas por hilos (borde superior de 2 px en tinta u oro, separadores de 1 px). Las tarjetas se reservan para cursos y convenios con imagen.
- **Portada:** titular a 7 columnas y marco tejido a 5; debajo, la banda de cifras en 2 × 2 (móvil) o 4 columnas.
- **Barra fija** de 72 px; el contenido de la portada compensa 75 px.

### Elevation & Depth

Plano por bandas: la profundidad la da el cambio de superficie (blanco, niebla, tinta, noche) y el marco tejido, no la sombra.

#### Shadow Vocabulary
- **Reposo** (`--shadow-reposo`: `0 1px 2px rgba(10, 37, 64, 0.06), 0 8px 24px -12px rgba(10, 37, 64, 0.18)`): botón principal de la portada, marco tejido, tarjeta de curso y botón de cierre del diálogo.
- **Flotante** (familia `rgba(3, 12, 22, …)`, valores en línea): menú desplegable de la barra, barra al desplazarse, panel móvil y diálogo de convenio. Solo lo que se superpone.

#### Named Rules
**The Band Before Shadow Rule.** Para separar un bloque, cambia la superficie o pon un hilo; la sombra de reposo es la única permitida en el flujo de la página.

### Shapes

Esquinas casi rectas: 6 px (`rounded-md`) en botones, tarjetas, diálogos y marcos de imagen; 4 px (`rounded-sm`) en la etiqueta de modalidad. Las píldoras solo existen en los indicadores del carrusel. Los marcos tejidos no tienen radio. El sello tejido se dibuja con `shape-rendering: crispEdges`, en celdas rectas, como el punto de una manta. Íconos lucide de 16 a 20 px.

### Components

#### Buttons
Firmes y rectos.
- **Primario sobre claro:** azul tinta, texto blanco semibold, 14 × 24 px de relleno, 6 px de radio, sombra de reposo en la portada; flecha en oro que avanza 2 px al pasar el cursor; hover a tinta media.
- **Secundario sobre claro:** borde de tinta al 25 %, texto tinta; al pasar el cursor, borde tinta pleno y fondo niebla. Lleva el ícono de WhatsApp cuando abre WhatsApp.
- **Sobre campo azul:** borde de oro y texto blanco; al pasar el cursor se rellena de oro con texto noche. En el cierre, el principal es blanco con texto tinta (hover oro claro).
- **Botón de ícono:** 44 × 44 px, 6 px de radio, borde hilo (claro) o blanco al 25 % (campo azul); controles del carrusel y del menú móvil.
- **Focus:** contorno de 3 px a 3 px de separación con `--foco`: oro sobre campo azul y tinta dentro de `.superficie-clara`.

#### Enlace con hilo
Texto tinta semibold con subrayado de oro de 2 px a 6 o 7 px de separación y flecha; al pasar el cursor, el subrayado pasa a tinta (a blanco sobre campo azul). Es la acción secundaria de cada sección.

#### Cards / Containers
- **Tarjeta de curso:** papel, borde hilo, 6 px de radio, sombra de reposo; imagen 16:10 con etiqueta de modalidad blanca de 4 px; cuerpo de 24 px; datos (inicio, duración, horario) en filas bajo un hilo; enlace con hilo al pie. Sin imagen, la trama de rombos con el sello.
- **Tarjeta de convenio:** sobre noche, fondo tinta con borde blanco al 12 %, lista fina de oro bajo la imagen, logo en una placa blanca de 56 px y siglas en oro.
- **Estado vacío y armazón:** caja de papel con borde hilo y sello tinta; el armazón repite la forma de la tarjeta en hilo con pulso.

#### Navigation
- **Barra:** noche, 72 px, marca (logo, «Horus Group» en Montserrat 800 y «Formación profesional» en oro) a la izquierda; enlaces Poppins 500 de 0,92 rem en sobre tinta, blancos al pasar el cursor, con un filete de oro de 2 px que se tensa desde la izquierda (activo, fijo). Bajo la barra, una lista fina de 3 px. Reclamaciones es un botón de borde oro.
- **Menú móvil:** panel lateral noche desde la derecha (Radix Dialog), ítems de 48 px; el activo en oro con fondo blanco al 10 % y filete.
- **Pie:** noche, abre con la franja de manta; rótulos de columna en oro; enlaces en sobre tinta con subrayado de oro al pasar el cursor.

#### Franja de manta (firma)
Banda de 16 px de listas horizontales (noche, oro 2 px, tinta, oro 1 px, tinta, oro 2 px, noche) en la entrada de cada campo azul y del pie; con `conTrama`, debajo, una cenefa de rombos de oro de 24 × 12 px al 70 %. La lista fina (oro 2 px, hueco 2 px, oro 1 px) es su versión de borde: marcos de foto, base de la barra y separadores de imagen.

#### Marco tejido (firma)
La foto real dentro de un paspartú azul tinta de 6 a 8 px con listas finas de oro arriba y abajo. Sin radio ni velo sobre la imagen; al pasar el cursor, la foto escala al 103 % en 700 ms con `--ease-salida`.

#### Sello tejido (firma)
Rombo escalonado de 24 unidades (`SelloTejido`), de 32 px sobre cada titular de sección; oro sobre campo azul y tinta sobre claro. Decorativo (`aria-hidden`).

#### Hilo tenso (movimiento firma)
En la portada, el subrayado del titular (`.subrayado-hilo`, 1,2 s con 0,2 s de retraso) y los filetes de las cifras (`.hilo-tenso`, 1,1 s escalonados 120 ms) se dibujan una sola vez con `--ease-salida` (`cubic-bezier(0.16, 1, 0.3, 1)`). Con movimiento reducido quedan quietos y completos.

#### Carruseles
Portada (7 s) y convenios (6 s, pista con desplazamiento por pasos): siempre con anterior, siguiente y pausa, y se detienen al pasar el cursor, al enfocar, con el detalle abierto o con movimiento reducido.

### Do's and Don'ts

#### Do:
- **Do** usar los tokens de `globals.css` (`bg-ink`, `text-tinta-suave`, `border-hilo`, `bg-niebla`, `shadow-reposo`) y las clases de tejido (`listas-manta`, `listas-fina`, `trama-rombos`).
- **Do** envolver toda sección clara en `.superficie-clara` para que el foco y el texto pasen a tinta.
- **Do** abrir cada sección con `EncabezadoSeccion` o con el sello tejido sobre el H2.
- **Do** entrar a cada campo azul con `FranjaManta`.
- **Do** mostrar fotos reales en el marco tejido, sin velo encima.
- **Do** dar a cada carrusel controles de anterior, siguiente y pausa, y detenerlo con movimiento reducido.

#### Don't:
- **Don't** mezclar tokens del panel (`styles/panel.css`) con los de la web, ni a la inversa.
- **Don't** poner `gold` como texto sobre fondo claro; usa `gold-text`.
- **Don't** rellenar superficies de oro en reposo ni usar degradados o brillos de oro.
- **Don't** poner etiquetas o antetítulos encima de un titular de sección.
- **Don't** volver a la portada de foto a sangre con velo azul y rejilla de tarjetas iguales.
- **Don't** añadir animaciones de aparición al desplazarse; el único movimiento orquestado es la entrada de la portada.
- **Don't** usar en piezas nuevas las clases heredadas de `globals.css` (`animate-line-shine`, `card-hover-border`, `animate-mover-horizontal`, `fade-in-up`, `--shadow-gold`): son del sitio anterior y no forman parte de este mundo.
