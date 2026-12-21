<?php

declare(strict_types=1);

namespace App\Services\Panel;

use App\Models\Certificado;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\Estudiante;
use App\Models\Matricula;
use App\Models\Reclamacion;
use App\Models\TransaccionPago;
use App\Models\User;
use App\Services\GestionPagos;
use App\Support\BusquedaLike;

/**
 * Búsqueda global del panel académico: estudiantes, matrículas y ediciones. Cada grupo se incluye SOLO si la
 * persona tiene el permiso de su módulo (el servidor no envía lo que no podría consultar). Devuelve lo mínimo para identificar y
 * enlazar (hasta {@see self::POR_GRUPO} por grupo); nunca montos, notas, enlaces virtuales ni códigos de verificación.
 */
final class BusquedaAcademica
{
    public const POR_GRUPO = 5;

    public const MIN = 2;

    public const MAX = 100;

    /** @return array<string, list<array<string, mixed>>> */
    public function buscar(User $user, string $texto): array
    {
        $texto = trim($texto);
        $grupos = [];
        if (mb_strlen($texto) < self::MIN) {
            return $grupos;
        }
        $texto = mb_substr($texto, 0, self::MAX);

        if ($user->can('estudiantes.ver')) {
            $q = Estudiante::query();
            BusquedaLike::contiene($q, ['dni', 'nombres', 'apellidos', 'telefono'], $texto);
            $grupos['estudiantes'] = $q->orderBy('apellidos')->orderBy('id')->limit(self::POR_GRUPO)->get()->map(fn (Estudiante $e): array => [
                'id' => $e->id,
                'texto' => trim($e->apellidos.', '.$e->nombres),
                'detalle' => implode(' · ', array_filter(['DNI '.$e->dni, $e->telefono ? 'Tel. '.$e->telefono : null])),
            ])->all();
        }

        if ($user->can('matriculas.ver')) {
            $numeroMatricula = ltrim($texto, '#');
            $consultaMatriculas = Matricula::query()->with(['estudiante:id,nombres,apellidos,dni', 'curso:id,codigo,nombre', 'convocatoria:id,codigo']);
            $consultaMatriculas->where(function ($w) use ($texto, $numeroMatricula): void {
                $w->whereHas('estudiante', fn ($e) => BusquedaLike::contiene($e, ['dni', 'nombres', 'apellidos'], $texto))
                    ->orWhereHas('curso', fn ($c) => BusquedaLike::contiene($c, ['codigo', 'nombre'], $texto))
                    ->orWhereHas('convocatoria', fn ($cv) => BusquedaLike::contiene($cv, ['codigo'], $texto));
                if ($numeroMatricula !== '' && ctype_digit($numeroMatricula) && strlen($numeroMatricula) <= 18) {
                    $w->orWhere('id', (int) $numeroMatricula);
                }
            });

            $grupos['matriculas'] = $consultaMatriculas->latest('id')->limit(self::POR_GRUPO)->get()->map(function (Matricula $m): array {
                $dni = $m->estudiante?->dni;
                $cursoModelo = $m->curso;
                $curso = $cursoModelo === null ? '' : trim(($cursoModelo->codigo ? $cursoModelo->codigo.' — ' : '').$cursoModelo->nombre);
                $partesDetalle = array_filter([
                    $dni !== null ? 'DNI '.$dni : null,
                    $curso,
                    $m->convocatoria?->codigo,
                    $m->estado,
                ]);

                return [
                    'id' => $m->id,
                    'texto' => '#'.$m->id.' · '.trim(($m->estudiante->apellidos ?? '').', '.($m->estudiante->nombres ?? '')),
                    'detalle' => implode(' · ', $partesDetalle),
                ];
            })->all();
        }

        if ($user->can('convocatorias.ver')) {
            // Las canceladas no admiten operaciones: no se ofrecen en la búsqueda rápida (siguen en el listado con su filtro).
            $q = Convocatoria::query()->with('curso:id,codigo,nombre')->where('estado', '!=', 'cancelada');
            $q->where(function ($w) use ($texto): void {
                BusquedaLike::contiene($w, ['codigo', 'nombre'], $texto);
                $w->orWhereHas('curso', fn ($c) => BusquedaLike::contiene($c, ['codigo', 'nombre'], $texto));
            });
            $grupos['ediciones'] = $q->orderByDesc('fecha_inicio')->limit(self::POR_GRUPO)->get()->map(fn (Convocatoria $c): array => [
                'identificador' => $c->identificador, 'texto' => $c->codigo, 'detalle' => $c->curso->nombre ?? '',
            ])->all();
        }

        if ($user->can('pagos.ver')) {
            $q = TransaccionPago::query()
                ->where('tipo', 'pago')
                ->whereNotNull('referencia')
                ->with(['obligacion.matricula.estudiante:id,nombres,apellidos']);
            BusquedaLike::contiene($q, ['referencia'], $texto);
            $grupos['pagos'] = $q->latest('id')->limit(self::POR_GRUPO)->get()->map(function (TransaccionPago $t): array {
                $est = $t->obligacion?->matricula?->estudiante;
                $nombre = $est ? trim($est->apellidos.', '.$est->nombres) : 'Pago';

                return [
                    'identificador' => $t->obligacion->identificador ?? '',
                    'matricula_id' => $t->obligacion?->matricula_id,
                    'texto' => 'Op. '.($t->referencia ?? '').' · '.$nombre,
                    'detalle' => 'S/ '.GestionPagos::formato(GestionPagos::leer($t->monto)).' · '.ucfirst((string) $t->estado),
                ];
            })->filter(fn (array $item): bool => $item['identificador'] !== '')->values()->all();
        }

        if ($user->can('cursos.ver')) {
            $q = Curso::query();
            BusquedaLike::contiene($q, ['codigo', 'nombre'], $texto);
            $grupos['cursos'] = $q->orderBy('nombre')->limit(self::POR_GRUPO)->get()->map(fn (Curso $c): array => [
                'id' => $c->id,
                'texto' => $c->codigo.' · '.$c->nombre,
                'detalle' => ucfirst((string) $c->modalidad).' · S/ '.GestionPagos::formato(GestionPagos::leer($c->precio)),
            ])->all();
        }

        if ($user->can('certificados.ver')) {
            $q = Certificado::query()->with(['estudiante:id,dni,nombres,apellidos', 'curso:id,nombre']);
            $q->where(function ($w) use ($texto): void {
                BusquedaLike::contiene($w, ['codigo'], $texto);
                $w->orWhereHas('estudiante', fn ($e) => BusquedaLike::contiene($e, ['dni', 'nombres', 'apellidos'], $texto));
            });
            $grupos['certificados'] = $q->latest('emitido_en')->limit(self::POR_GRUPO)->get()->map(fn (Certificado $c): array => [
                'codigo' => $c->codigo,
                'texto' => $c->codigo.' · '.($c->estudiante ? trim($c->estudiante->nombres.' '.$c->estudiante->apellidos) : 'Estudiante'),
                'detalle' => ($c->curso->nombre ?? 'Curso').' · '.$c->estado->etiqueta(),
            ])->all();
        }

        if ($user->can('reclamaciones.ver')) {
            $q = Reclamacion::query();
            BusquedaLike::contiene($q, ['numero', 'nombres', 'apellidos', 'numero_documento'], $texto);
            $grupos['reclamaciones'] = $q->latest('recibida_at')->limit(self::POR_GRUPO)->get()->map(fn (Reclamacion $r): array => [
                'identificador' => $r->identificador,
                'texto' => $r->numero.' · '.trim($r->nombres.' '.$r->apellidos),
                'detalle' => ($r->tipo === 'reclamo' ? 'Reclamo' : 'Queja').' · '.ucfirst(str_replace('_', ' ', (string) $r->estado)),
            ])->all();
        }

        return array_map(static fn (array $grupo): array => array_values($grupo), $grupos);
    }
}
