<?php

declare(strict_types=1);

namespace App\Domain\Reportes;

use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\MensajeContacto;
use App\Models\ObligacionPago;
use App\Models\Reclamacion;
use App\Models\TransaccionPago;

final class ResumenService
{
    /** @return array<string, mixed> */
    public function tablero(): array
    {
        $convocatoriasActivas = Convocatoria::query()
            ->with('curso:id,nombre,codigo')
            ->whereIn('estado', ['abierta', 'en_curso'])
            ->orderBy('fecha_inicio')
            ->limit(6)
            ->get()
            ->map(fn (Convocatoria $c): array => [
                'id' => $c->id,
                'identificador' => $c->identificador,
                'codigo' => $c->codigo,
                'nombre' => $c->nombre,
                'curso' => $c->curso->nombre,
                'modalidad' => $c->modalidad,
                'estado' => $c->estado,
                'fecha_inicio' => $c->fecha_inicio->toDateString(),
                'cupos_maximos' => $c->cupos_maximos,
                'cupos_ocupados' => $c->cupos_ocupados,
            ]);

        $pagosPendientes = TransaccionPago::query()
            ->with(['obligacion.matricula.estudiante:id,nombres,apellidos,dni', 'metodo:id,nombre'])
            ->where('estado', 'pendiente')
            ->latest('fecha_pago')
            ->limit(6)
            ->get()
            ->map(fn (TransaccionPago $t): array => [
                'id' => $t->id,
                'monto' => (string) $t->monto,
                'metodo' => $t->metodo->nombre,
                'fecha_pago' => $t->fecha_pago->toDateString(),
                'matricula_id' => $t->obligacion->matricula_id,
                'estudiante' => $t->obligacion->matricula->estudiante->nombre_completo,
            ]);

        return [
            'kpis' => [
                'estudiantes_activos' => Estudiante::query()->where('estado', 'activo')->count(),
                'cursos_activos' => Curso::query()->where('estado', 'activo')->count(),
                'matriculas_vigentes' => Matricula::query()->whereIn('estado', ['pendiente', 'pagada'])->count(),
                'pagos_pendientes_confirmar' => TransaccionPago::query()->where('estado', 'pendiente')->count(),
                'recaudado_mes' => (float) TransaccionPago::query()
                    ->where('tipo', 'pago')
                    ->where('estado', 'confirmado')
                    ->whereMonth('fecha_pago', now('America/Lima')->month)
                    ->whereYear('fecha_pago', now('America/Lima')->year)
                    ->sum('monto'),
                'saldo_por_cobrar' => (float) ObligacionPago::query()
                    ->whereIn('estado', ['pendiente', 'parcial'])
                    ->sum('saldo_pendiente'),
                'certificados_emitidos' => Certificado::query()->where('estado', 'emitido')->count(),
                'reclamaciones_pendientes' => Reclamacion::query()->whereIn('estado', ['recibida', 'en_revision'])->count(),
                'mensajes_nuevos' => MensajeContacto::query()->where('estado', 'nuevo')->count(),
            ],
            'convocatorias' => $convocatoriasActivas,
            'pagos_pendientes' => $pagosPendientes,
            'alertas' => [
                'reclamaciones_por_vencer' => Reclamacion::query()
                    ->whereIn('estado', ['recibida', 'en_revision'])
                    ->whereDate('fecha_limite', '<=', now('America/Lima')->addDays(3)->toDateString())
                    ->count(),
                'cobros_vencidos' => ObligacionPago::query()
                    ->whereIn('estado', ['pendiente', 'parcial'])
                    ->whereDate('fecha_vencimiento', '<', now('America/Lima')->toDateString())
                    ->count(),
            ],
        ];
    }

    /** @return array<string, list<array<string, string>>> */
    public function buscar(string $query): array
    {
        $termino = trim($query);
        if (mb_strlen($termino) < 2) {
            return ['estudiantes' => [], 'cursos' => [], 'convocatorias' => [], 'matriculas' => []];
        }

        $like = '%'.$termino.'%';

        return [
            'estudiantes' => array_values(Estudiante::query()
                ->where(fn ($q) => $q->where('dni', 'like', $like)->orWhere('nombres', 'like', $like)->orWhere('apellidos', 'like', $like))
                ->limit(5)->get()
                ->map(fn (Estudiante $e): array => [
                    'titulo' => $e->nombre_completo,
                    'subtitulo' => "DNI {$e->dni}",
                    'url' => "/admin/estudiantes/{$e->id}",
                ])->all()),
            'cursos' => array_values(Curso::query()
                ->where(fn ($q) => $q->where('codigo', 'like', $like)->orWhere('nombre', 'like', $like))
                ->limit(5)->get()
                ->map(fn (Curso $c): array => [
                    'titulo' => $c->nombre,
                    'subtitulo' => $c->codigo,
                    'url' => "/admin/cursos/{$c->id}",
                ])->all()),
            'convocatorias' => array_values(Convocatoria::query()
                ->where(fn ($q) => $q->where('codigo', 'like', $like)->orWhere('nombre', 'like', $like))
                ->limit(5)->get()
                ->map(fn (Convocatoria $c): array => [
                    'titulo' => $c->nombre,
                    'subtitulo' => "{$c->codigo} · {$c->estado}",
                    'url' => "/admin/convocatorias/{$c->identificador}",
                ])->all()),
            'matriculas' => array_values(Matricula::query()
                ->with('estudiante:id,nombres,apellidos')
                ->where('codigo', 'like', $like)
                ->limit(5)->get()
                ->map(fn (Matricula $m): array => [
                    'titulo' => $m->codigo,
                    'subtitulo' => $m->estudiante->nombre_completo,
                    'url' => "/admin/matriculas/{$m->id}",
                ])->all()),
        ];
    }
}
