<?php

declare(strict_types=1);

return [
    /* Tope de cupos de un curso o de una edición: los grupos son de hasta 10 personas. */
    'cupos_maximos' => 10,

    /* Si es true, un certificado exige que la edición esté en estado `cerrada` (apagado por defecto: no cambia el comportamiento previo). */
    'certificado_exige_acta_cerrada' => filter_var(env('HORUS_CERTIFICADO_EXIGE_ACTA', false), FILTER_VALIDATE_BOOLEAN),

    /*
     * Estados automáticos de ediciones (`horus:ediciones-estados`, diario). APAGADO por defecto: el propietario decide cuándo
     * activarlo. `abierta` pasa a `en_curso` el día de inicio y `en_curso` a `cerrada` tras `dias_para_cerrar` días del fin.
     */
    'ediciones_estados_auto' => [
        'activo' => filter_var(env('EDICIONES_ESTADOS_AUTO_ENABLED', false), FILTER_VALIDATE_BOOLEAN),
        'dias_para_cerrar' => (int) env('EDICIONES_DIAS_PARA_CERRAR', 7),
    ],

    /*
     * Días de vigencia que se proponen en el formulario de la ficha pública de un curso (SugerenciasFichaCurso). El resto de
     * datos propuestos sale del propio curso.
     */
    'ficha_sugerencias' => [
        'vigencia_dias' => 30,
    ],
];
