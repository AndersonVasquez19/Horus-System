<?php

declare(strict_types=1);

namespace App\Services;

use Illuminate\Support\Facades\DB;

/**
 * Borrado definitivo de un estudiante y de todo lo que depende de él. Solo lo llama GestionEstudiantes, dentro de su
 * transacción y con el estudiante ya bloqueado. No usa modelos: algunos (cobranza) prohíben borrar a propósito.
 */
final class PurgaEstudiante
{
    /** @return list<string> rutas de los comprobantes, para borrar los archivos cuando la transacción se confirme */
    public function ejecutar(int $estudianteId): array
    {
        // Abre la única excepción a la inmutabilidad del libro de pagos (migración 000110); dura esta transacción.
        $this->permitirBorrarPagos('on');

        $matriculas = DB::table('matriculas')->where('estudiante_id', $estudianteId)->pluck('id');
        $obligaciones = DB::table('obligaciones_pago')->whereIn('matricula_id', $matriculas)->pluck('id');
        $cuotas = DB::table('cuotas_obligacion')->whereIn('obligacion_pago_id', $obligaciones)->pluck('id');
        $transacciones = DB::table('transacciones_pago')->whereIn('obligacion_pago_id', $obligaciones)->pluck('identificador', 'id');

        $rutas = [];
        foreach (DB::table('comprobantes_pago')->whereIn('transaccion_pago_id', $transacciones->keys())->pluck('ruta') as $ruta) {
            if (is_string($ruta)) {
                $rutas[] = $ruta;
            }
        }

        $aprobaciones = [];
        foreach ($transacciones as $identificador) {
            if (is_string($identificador)) {
                array_push($aprobaciones, 'reverso:'.$identificador, 'reverso:'.$identificador.':usada');
            }
        }
        DB::table('aprobaciones_internas')->whereIn('referencia', $aprobaciones)->delete();

        DB::table('asignaciones_pago')->whereIn('cuota_obligacion_id', $cuotas)->delete();
        DB::table('comprobantes_pago')->whereIn('transaccion_pago_id', $transacciones->keys())->delete();
        // Los reversos apuntan a su pago: se borran primero.
        DB::table('transacciones_pago')->whereIn('obligacion_pago_id', $obligaciones)->whereNotNull('reversa_de_id')->delete();
        DB::table('transacciones_pago')->whereIn('obligacion_pago_id', $obligaciones)->delete();
        DB::table('cuotas_obligacion')->whereIn('id', $cuotas)->delete();
        DB::table('seguimientos_cobranza')->whereIn('obligacion_pago_id', $obligaciones)->delete();
        DB::table('obligaciones_pago')->whereIn('id', $obligaciones)->delete();

        DB::table('certificados')->where('estudiante_id', $estudianteId)->orWhereIn('matricula_id', $matriculas)->delete();
        DB::table('calificaciones')->whereIn('matricula_id', $matriculas)->delete();
        DB::table('asistencias')->whereIn('matricula_id', $matriculas)->delete();
        // Avisos de matrícula y encuestas caen en cascada con la matrícula.
        DB::table('matriculas')->whereIn('id', $matriculas)->delete();

        DB::table('notas_estudiante')->where('estudiante_id', $estudianteId)->delete();
        DB::table('lista_espera')->where('estudiante_id', $estudianteId)->delete();
        DB::table('avisos_externos')->where('estudiante_id', $estudianteId)->delete();
        DB::table('estudiantes')->where('id', $estudianteId)->delete();

        $this->permitirBorrarPagos('off');

        return $rutas;
    }

    private function permitirBorrarPagos(string $valor): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::select("select set_config('horus.purga_estudiante', ?, true)", [$valor]);
        }
    }
}
