<?php

declare(strict_types=1);

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

final class MetodosPagoSeeder extends Seeder
{
    public function run(): void
    {
        $metodos = [
            ['codigo' => 'yape', 'nombre' => 'Yape', 'requiere_referencia' => true, 'requiere_comprobante' => true, 'orden' => 1],
            ['codigo' => 'plin', 'nombre' => 'Plin', 'requiere_referencia' => true, 'requiere_comprobante' => true, 'orden' => 2],
            ['codigo' => 'transferencia', 'nombre' => 'Transferencia bancaria', 'requiere_referencia' => true, 'requiere_comprobante' => true, 'orden' => 3],
            ['codigo' => 'tarjeta', 'nombre' => 'Tarjeta (POS)', 'requiere_referencia' => true, 'requiere_comprobante' => false, 'orden' => 4],
            ['codigo' => 'efectivo', 'nombre' => 'Efectivo en sede', 'requiere_referencia' => false, 'requiere_comprobante' => false, 'orden' => 5],
        ];

        $now = now();
        foreach ($metodos as $metodo) {
            DB::table('metodos_pago')->updateOrInsert(
                ['codigo' => $metodo['codigo']],
                [
                    'nombre' => $metodo['nombre'],
                    'requiere_referencia' => $metodo['requiere_referencia'],
                    'requiere_comprobante' => $metodo['requiere_comprobante'],
                    'activo' => true,
                    'orden' => $metodo['orden'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
            );
        }
    }
}
