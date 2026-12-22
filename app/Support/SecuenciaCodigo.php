<?php

declare(strict_types=1);

namespace App\Support;

use Illuminate\Support\Facades\DB;

final class SecuenciaCodigo
{
    public static function siguiente(string $prefijo, string $clave, int $pad = 5): string
    {
        $anio = (int) now('America/Lima')->year;
        $claveAnual = $clave.'_'.$anio;

        $correlativo = DB::transaction(function () use ($claveAnual, $anio): int {
            $fila = DB::table('secuencias_codigo')->where('clave', $claveAnual)->lockForUpdate()->first();
            if ($fila === null) {
                DB::table('secuencias_codigo')->insert([
                    'clave' => $claveAnual,
                    'anio' => $anio,
                    'correlativo' => 1,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);

                return 1;
            }

            $nuevo = ((int) $fila->correlativo) + 1;
            DB::table('secuencias_codigo')->where('clave', $claveAnual)->update([
                'correlativo' => $nuevo,
                'updated_at' => now(),
            ]);

            return $nuevo;
        });

        return sprintf('%s-%d-%0'.$pad.'d', $prefijo, $anio, $correlativo);
    }
}
