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
