<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Estudiante;
use App\Support\BusquedaLike;
use App\Support\Entrada;
use App\Support\HoraLocal;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

/**
 * Reportes de ediciones, certificados y estudiantes sin matrícula (auditoría de las secciones académicas, 30/11/2026).
 *
 * Cada reporte se describe una sola vez (consulta, columnas, filas y resumen) y de ahí salen la vista del panel, el Excel y el
 * PDF. Los resúmenes se calculan con agregados sobre la misma consulta filtrada. Los importes solo salen con `pagos.ver`.
 *
 * @phpstan-type Columna array{titulo: string, formato: 'texto'|'numero'|'fecha'|'moneda'|'estado_edicion'|'estado_certificado'}
 * @phpstan-type Fila array{clave: string, enlace: string|null, celdas: list<string|int|null>}
 * @phpstan-type Resumen list<array{etiqueta: string, valor: string}>
 */
final class ReportesTabulares
{
    /** Tipo => permiso del módulo de origen (además de `reportes.*`). */
    public const PERMISOS = [
        'ediciones' => 'convocatorias.ver',
        'certificados' => 'certificados.ver',
        'estudiantes_sin_matricula' => 'estudiantes.ver',
    ];

    public const TITULOS = [
        'ediciones' => 'Reporte de Convocatorias',
        'certificados' => 'Reporte de Certificados',
        'estudiantes_sin_matricula' => 'Estudiantes sin matrícula',
    ];

    /**
     * @param  array<string, mixed>  $filtros
     * @return Builder<covariant Model>
     */
    public function consulta(string $tipo, array $filtros): Builder
    {
        return match ($tipo) {
            'ediciones' => $this->ediciones($filtros),
            'certificados' => $this->certificados($filtros),
            default => $this->sinMatricula($filtros),
        };
    }

    /** @return list<Columna> */
    public function columnas(string $tipo, bool $montos): array
    {
        $texto = fn (string $t): array => ['titulo' => $t, 'formato' => 'texto'];

        return match ($tipo) {
            'ediciones' => [
                $texto('Código'), $texto('Curso'), ['titulo' => 'Estado', 'formato' => 'estado_edicion'],
                ['titulo' => 'Inicio', 'formato' => 'fecha'], ['titulo' => 'Fin', 'formato' => 'fecha'],
                ['titulo' => 'Cupos', 'formato' => 'numero'], ['titulo' => 'Matriculados', 'formato' => 'numero'], ['titulo' => 'Ocupación %', 'formato' => 'numero'],
                ...($montos ? [['titulo' => 'Recaudado', 'formato' => 'moneda']] : []),
            ],
            'certificados' => [
                $texto('Código'), $texto('Estudiante'), $texto('DNI'), $texto('Curso'), $texto('Convocatoria'),
                ['titulo' => 'Emitido', 'formato' => 'fecha'], ['titulo' => 'Estado', 'formato' => 'estado_certificado'], ['titulo' => 'Anulado', 'formato' => 'fecha'],
            ],
            default => [$texto('DNI'), $texto('Estudiante'), $texto('Teléfono'), $texto('Correo'), ['titulo' => 'Registrado', 'formato' => 'fecha']],
        };
    }

    /**
     * Filas de un tramo ya consultado.
     *
     * @param  iterable<int, Model>  $modelos
     * @return list<Fila>
     */
    public function filas(string $tipo, iterable $modelos, bool $montos): array
    {
        $lista = collect($modelos)->values();
        $recaudado = $tipo === 'ediciones' && $montos ? $this->recaudadoPorEdicion(array_values($lista->map(fn (Model $m): int => Entrada::entero($m->getKey()))->all())) : [];

        return array_values($lista->map(function (Model $modelo) use ($montos, $recaudado): array {
            if ($modelo instanceof Convocatoria) {
                $matriculados = Entrada::entero($modelo->getAttribute('matriculados'));

                return [
                    'clave' => $modelo->identificador,
                    'enlace' => '/admin/academico/convocatorias/'.$modelo->identificador,
                    'celdas' => [
                        $modelo->codigo,
                        $modelo->curso !== null ? $modelo->curso->nombre : '—',
                        $modelo->estado,
                        $modelo->fecha_inicio->toDateString(),
                        $modelo->fecha_fin->toDateString(),
                        $modelo->cupos_maximos,
                        $matriculados,
                        $modelo->cupos_maximos > 0 ? (int) round($matriculados * 100 / $modelo->cupos_maximos) : 0,
                        ...($montos ? [number_format($recaudado[$modelo->id] ?? 0.0, 2, '.', '')] : []),
                    ],
                ];
            }
            if ($modelo instanceof Certificado) {
                $estudiante = $modelo->estudiante;

                return [
                    'clave' => $modelo->identificador,
                    'enlace' => null,
                    'celdas' => [
                        $modelo->codigo,
                        $estudiante !== null ? trim($estudiante->nombres.' '.$estudiante->apellidos) : '—',
                        $estudiante?->dni,
                        $modelo->curso?->nombre,
                        $modelo->convocatoria?->codigo,
                        $this->diaLima($modelo->emitido_en),
                        $modelo->estado->value,
                        $this->diaLima($modelo->anulado_en),
                    ],
                ];
            }
            /** @var Estudiante $modelo */

            return [
                'clave' => (string) $modelo->id,
                'enlace' => '/admin/academico/estudiantes/'.$modelo->id,
                'celdas' => [$modelo->dni, trim($modelo->apellidos.', '.$modelo->nombres), $modelo->telefono, $modelo->email, $this->diaLima($modelo->created_at)],
            ];
        })->all());
    }

    /**
     * Los cupos y la ocupación de ediciones solo cuentan las que se ofertan (ni borrador ni cancelada).
     *
     * @param  Builder<covariant Model>  $consulta
     * @return Resumen
     */
    public function resumen(string $tipo, Builder $consulta, bool $montos): array
    {
        $dato = fn (string $etiqueta, int|string $valor): array => ['etiqueta' => $etiqueta, 'valor' => (string) $valor];

        if ($tipo === 'ediciones') {
            $ids = (clone $consulta)->reorder()->pluck('convocatorias.id');
            // Una convocatoria cancelada o en borrador se lista, pero no ofrece cupos: no entra en la ocupación.
            $ofertadas = Convocatoria::query()->whereIn('id', $ids)->whereNotIn('estado', ['borrador', 'cancelada'])->pluck('id');
            $cupos = Entrada::entero(Convocatoria::query()->whereIn('id', $ofertadas)->sum('cupos_maximos'));
            $matriculados = DB::table('matriculas')->whereIn('convocatoria_id', $ofertadas)->whereNull('deleted_at')->where('estado', '!=', 'anulada')->count();

            return [
                $dato('Convocatorias', $ids->count()),
                $dato('Cupos ofertados', $cupos),
                $dato('Matriculados', $matriculados),
                $dato('Ocupación', ($cupos > 0 ? (int) round($matriculados * 100 / $cupos) : 0).' %'),
                ...($montos ? [$dato('Recaudado', 'S/ '.number_format(array_sum($this->recaudadoPorEdicion(array_values($ids->map(fn ($id): int => Entrada::entero($id))->all()))), 2))] : []),
            ];
        }
        if ($tipo === 'certificados') {
            $total = (clone $consulta)->count();
            $anulados = (clone $consulta)->where('estado', 'anulado')->count();

            return [$dato('Certificados', $total), $dato('Vigentes', $total - $anulados), $dato('Anulados', $anulados)];
        }

        return [
            $dato('Sin matrícula', (clone $consulta)->count()),
            $dato('Con teléfono', (clone $consulta)->whereNotNull('telefono')->count()),
            $dato('Con correo', (clone $consulta)->whereNotNull('email')->count()),
        ];
    }

    /**
     * Confirmado neto del libro de pagos por edición (obligaciones vigentes de matrículas no eliminadas).
     *
     * @param  list<int>  $ids
     * @return array<int, float>
     */
    private function recaudadoPorEdicion(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        $filas = DB::table('matriculas as m')
            ->join('obligaciones_pago as o', fn ($j) => $j->on('o.matricula_id', '=', 'm.id')->where('o.estado', 'vigente'))
            ->join('transacciones_pago as t', fn ($j) => $j->on('t.obligacion_pago_id', '=', 'o.id')->where('t.estado', 'confirmada'))
            ->whereIn('m.convocatoria_id', $ids)
            ->whereNull('m.deleted_at')
            ->groupBy('m.convocatoria_id')
            ->selectRaw("m.convocatoria_id as edicion, SUM(CASE WHEN t.tipo = 'pago' THEN t.monto ELSE -t.monto END) as neto")
            ->get();

        $salida = [];
        foreach ($filas as $fila) {
            $salida[Entrada::entero($fila->edicion)] = Entrada::decimal($fila->neto);
        }

        return $salida;
    }

    /**
     * @param  array<string, mixed>  $filtros
     * @return Builder<Convocatoria>
     */
    private function ediciones(array $filtros): Builder
    {
        $consulta = Convocatoria::query()
            ->select('convocatorias.*')
            ->selectSub(
                DB::table('matriculas')->selectRaw('count(*)')->whereColumn('matriculas.convocatoria_id', 'convocatorias.id')->whereNull('deleted_at')->where('estado', '!=', 'anulada'),
                'matriculados',
            )
            ->with('curso:id,codigo,nombre');
        if (isset($filtros['curso_id'])) {
            $consulta->where('curso_id', Entrada::entero($filtros['curso_id']));
        }
        if (isset($filtros['estado'])) {
            $consulta->where('estado', $filtros['estado']);
        }
        if (isset($filtros['desde'])) {
            $consulta->whereDate('fecha_inicio', '>=', Entrada::texto($filtros['desde']));
        }
        if (isset($filtros['hasta'])) {
            $consulta->whereDate('fecha_inicio', '<=', Entrada::texto($filtros['hasta']));
        }
        if (isset($filtros['busqueda'])) {
            BusquedaLike::contiene($consulta, ['codigo', 'nombre'], Entrada::texto($filtros['busqueda']));
        }

        return $consulta->orderByDesc('fecha_inicio')->orderByDesc('convocatorias.id');
    }

    /**
     * @param  array<string, mixed>  $filtros
     * @return Builder<Certificado>
     */
    private function certificados(array $filtros): Builder
    {
        $consulta = Certificado::query()->with(['estudiante:id,dni,nombres,apellidos', 'curso:id,codigo,nombre', 'convocatoria:id,codigo']);
        if (isset($filtros['curso_id'])) {
            $consulta->where('curso_id', Entrada::entero($filtros['curso_id']));
        }
        if (isset($filtros['convocatoria'])) {
            $consulta->whereHas('convocatoria', fn (Builder $c) => $c->where('identificador', $filtros['convocatoria']));
        }
        if (isset($filtros['estado'])) {
            $consulta->where('estado', $filtros['estado']);
        }
        $this->entreDiasDeLima($consulta, 'emitido_en', $filtros);
        if (isset($filtros['busqueda'])) {
            $b = Entrada::texto($filtros['busqueda']);
            $consulta->where(function (Builder $q) use ($b): void {
                BusquedaLike::contiene($q, ['codigo'], $b);
                $q->orWhereHas('estudiante', fn (Builder $e) => BusquedaLike::contiene($e, ['dni', 'nombres', 'apellidos'], $b));
            });
        }

        return $consulta->orderByDesc('emitido_en')->orderByDesc('id');
    }

    /**
     * @param  array<string, mixed>  $filtros
     * @return Builder<Estudiante>
     */
    private function sinMatricula(array $filtros): Builder
    {
        // La relación `matriculas` excluye las eliminadas: quien solo tiene anuladas o eliminadas cuenta como sin matrícula.
        $consulta = Estudiante::query()->where('estado', 'activo')->whereDoesntHave('matriculas', fn (Builder $m) => $m->where('estado', '!=', 'anulada'));
        $this->entreDiasDeLima($consulta, 'created_at', $filtros);
        if (isset($filtros['busqueda'])) {
            BusquedaLike::contiene($consulta, ['dni', 'nombres', 'apellidos'], Entrada::texto($filtros['busqueda']));
        }

        return $consulta->orderBy('apellidos')->orderBy('nombres')->orderBy('id');
    }

    /**
     * Días completos de Lima sobre una columna con hora guardada en UTC.
     *
     * @param  Builder<covariant Model>  $consulta
     * @param  array<string, mixed>  $filtros
     */
    private function entreDiasDeLima(Builder $consulta, string $columna, array $filtros): void
    {
        if (isset($filtros['desde'])) {
            $consulta->where($columna, '>=', CarbonImmutable::parse(Entrada::texto($filtros['desde']), HoraLocal::ZONA)->startOfDay()->utc());
        }
        if (isset($filtros['hasta'])) {
            $consulta->where($columna, '<=', CarbonImmutable::parse(Entrada::texto($filtros['hasta']), HoraLocal::ZONA)->endOfDay()->utc());
        }
    }

    private function diaLima(?\DateTimeInterface $momento): ?string
    {
        return $momento === null ? null : CarbonImmutable::instance($momento)->setTimezone(HoraLocal::ZONA)->toDateString();
    }
}
