<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Lleva a la base la regla «a lo sumo un certificado emitido por matrícula», que hasta ahora solo garantizaba la aplicación.
 *
 * Aditiva y reversible (índice único parcial; los anulados no cuentan). Antes de crear nada comprueba los datos: si ya hay
 * duplicados se detiene con el detalle y no cambia nada. No borra ni anula certificados.
 */
return new class extends Migration
{
    private const INDEX = 'certificados_emitido_unico';

    public function up(): void
    {
        $duplicadas = DB::table('certificados')
            ->select('matricula_id')
            ->where('estado', 'emitido')
            ->groupBy('matricula_id')
            ->havingRaw('count(*) > 1')
            ->limit(20)
            ->pluck('matricula_id');

        if ($duplicadas->isNotEmpty()) {
            throw new RuntimeException(
                'Hay matrículas con más de un certificado emitido; anula los sobrantes antes de migrar (matrículas: '
                .$duplicadas->implode(', ').').'
            );
        }

        // SQLite y PostgreSQL admiten índices únicos parciales: la regla también rige en la suite.
        DB::statement('create unique index '.self::INDEX." on certificados (matricula_id) where estado = 'emitido'");
    }

    public function down(): void
    {
        DB::statement('drop index if exists '.self::INDEX);
    }
};
