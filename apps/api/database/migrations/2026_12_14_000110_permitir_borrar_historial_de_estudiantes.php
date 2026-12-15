<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Eliminar un estudiante borra todo su historial, incluidos sus pagos (decisión del propietario, 14/12/2026). El libro
 * de pagos sigue siendo inmutable: solo admite borrados dentro de la transacción que activa
 * `horus.purga_estudiante` (GestionEstudiantes); editar un pago continúa prohibido siempre.
 *
 * Solo PostgreSQL: en SQLite no existen estos triggers.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->funciones("tg_op = 'DELETE' and current_setting('horus.purga_estudiante', true) = 'on'");
    }

    public function down(): void
    {
        $this->funciones('false');
    }

    private function funciones(string $permiteBorrar): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::unprepared(<<<SQL
create or replace function transacciones_pago_inmutable() returns trigger language plpgsql as \$fn\$
begin
    if $permiteBorrar then return old; end if;
    if tg_op = 'DELETE' then raise exception 'El libro de pagos no admite borrados'; end if;
    if old.estado <> 'pendiente' or new.id <> old.id or new.obligacion_pago_id <> old.obligacion_pago_id or new.monto <> old.monto
       or new.tipo <> old.tipo or new.metodo_pago_id <> old.metodo_pago_id or new.fecha_pago <> old.fecha_pago then
        raise exception 'El libro de pagos es inmutable';
    end if;
    return new;
end \$fn\$
SQL);
        DB::unprepared(<<<SQL
create or replace function asignaciones_pago_inmutable() returns trigger language plpgsql as \$fn\$
begin
    if $permiteBorrar then return old; end if;
    raise exception 'Las asignaciones de pago son inmutables';
end \$fn\$
SQL);
    }
};
