<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Curso;
use App\Models\CursoPublicacion;
use App\Models\User;
use App\Support\Entrada;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Exceptions\PermissionDoesNotExist;
use stdClass;

class CatalogoPublicoCursos
{
    /** @return list<array{titulo: string, resumen: string, modalidad: string, horario: ?string, inscripcion: ?string, vigente_desde: string, vigente_hasta: string}> */
    public function vigentes(): array
    {
        return array_map(
            static fn (object $p): array => [
                'titulo' => (string) $p->titulo,
                'resumen' => (string) $p->resumen,
                'modalidad' => (string) $p->modalidad,
                'horario' => $p->horario === null ? null : (string) $p->horario,
                'inscripcion' => $p->inscripcion === null ? null : (string) $p->inscripcion,
                'vigente_desde' => substr((string) $p->vigente_desde, 0, 10),
                'vigente_hasta' => substr((string) $p->vigente_hasta, 0, 10),
            ],
            $this->consultarFilas(false),
        );
    }

    /**
     * Contrato de lectura para una conexión futura de la web; no es un endpoint.
     *
     * @return array{version: string, habilitado: bool, total: int, cursos: list<array{titulo: string, resumen: string, imagen_url: ?string, modalidad: string, horario: ?string, fecha_inicio: ?string, duracion: ?string, certificacion: ?string, temario: ?string, inscripcion: ?string, vigente_desde: string, vigente_hasta: string}>}
     */
    public function paraWeb(): array
    {
        $habilitado = (bool) config('catalogo-publico.enabled', false);
        $fichas = $habilitado
            ? array_map(
                static fn (stdClass $p): array => [
                    'titulo' => (string) $p->titulo,
                    'resumen' => (string) $p->resumen,
                    'imagen_url' => ImagenesCursos::url(isset($p->imagen_ruta) ? (string) $p->imagen_ruta : null),
                    'modalidad' => (string) $p->modalidad,
                    'horario' => $p->horario === null ? null : (string) $p->horario,
                    'fecha_inicio' => self::inicioPublicable(isset($p->fecha_inicio) ? (string) $p->fecha_inicio : null),
                    'duracion' => isset($p->duracion) ? (string) $p->duracion : null,
                    'certificacion' => isset($p->certificacion) ? (string) $p->certificacion : null,
                    'temario' => isset($p->temario) ? (string) $p->temario : null,
                    'inscripcion' => $p->inscripcion === null ? null : (string) $p->inscripcion,
                    'vigente_desde' => substr((string) $p->vigente_desde, 0, 10),
                    'vigente_hasta' => substr((string) $p->vigente_hasta, 0, 10),
                ],
                $this->consultarFilas(true),
            )
            : [];

        return ['version' => '1.0', 'habilitado' => $habilitado, 'total' => count($fichas), 'cursos' => $fichas];
    }

    /**
     * Fecha de inicio (`Y-m-d`) que puede mostrarse al público: solo mientras sea posterior a hoy en Lima, la misma
     * regla que `PublicarCursoRequest` aplica al guardar. Después la ficha sigue publicada sin ese dato y el panel
     * conserva la fecha guardada. La usan la web (`paraWeb()`) y el catálogo del asistente.
     */
    public static function inicioPublicable(?string $fecha): ?string
    {
        $dia = substr(trim((string) $fecha), 0, 10);

        return $dia !== '' && $dia > now('America/Lima')->toDateString() ? $dia : null;
    }

    /**
     * Título y ruta guardada de la portada de una ficha que la web pública puede mostrar ahora (mismo interruptor y
     * misma autorización que `paraWeb()`), o `null` si esa ficha no es visible.
     *
     * @return array{titulo: string, imagen_ruta: ?string}|null
     */
    public function portadaAutorizada(int $publicacionId): ?array
    {
        if (! config('catalogo-publico.enabled', false)) {
            return null;
        }
        foreach ($this->consultarFilas(true) as $p) {
            if (Entrada::entero($p->id ?? null) === $publicacionId) {
                return [
                    'titulo' => Entrada::texto($p->titulo ?? null),
                    'imagen_ruta' => isset($p->imagen_ruta) ? Entrada::texto($p->imagen_ruta) : null,
                ];
            }
        }

        return null;
    }

    /**
     * Identificadores de quienes hoy pueden autorizar fichas: la web solo muestra las que autorizó alguien que aún conserva
     * `cursos.publicar`. Se calcula una vez por petición HTTP (no por curso).
     *
     * @return list<int>
     */
    public static function autoresVigentes(): array
    {
        $atributos = request()->attributes;
        $guardado = $atributos->get('catalogo_autores_vigentes');
        if (is_array($guardado)) {
            /** @var list<int> $guardado */
            return $guardado;
        }

        try {
            $ids = array_values(User::permission('cursos.publicar')->pluck('users.id')->map(fn (mixed $id): int => Entrada::entero($id))->all());
        } catch (PermissionDoesNotExist) {
            $ids = [];
        }
        $atributos->set('catalogo_autores_vigentes', $ids);

        return $ids;
    }

    /**
     * Qué ve hoy el público de este curso, con las MISMAS condiciones que la web (`consultarFilas(true)`): el panel lo
     * usa para no decir «publicado» de una ficha que la web no muestra. `motivo` es null si es visible.
     *
     * @param  array{publicada: bool, vigente_desde: string, vigente_hasta: string, autorizado_por: ?int, autorizado_at: ?string}|null  $ficha
     * @return array{visible: bool, motivo: 'curso_eliminado'|'curso_inactivo'|'no_publicada'|'programada'|'vencida'|'catalogo_apagado'|'autor_sin_permiso'|null}
     */
    public static function diagnostico(bool $cursoEliminado, string $cursoEstado, ?array $ficha): array
    {
        $hoy = now('America/Lima')->toDateString();
        $motivo = match (true) {
            $cursoEliminado => 'curso_eliminado',
            $cursoEstado !== 'activo' => 'curso_inactivo',
            $ficha === null || ! $ficha['publicada'] => 'no_publicada',
            $ficha['vigente_desde'] > $hoy => 'programada',
            $ficha['vigente_hasta'] < $hoy => 'vencida',
            ! config('catalogo-publico.enabled', false) => 'catalogo_apagado',
            $ficha['autorizado_por'] === null
                || $ficha['autorizado_at'] === null
                || $ficha['autorizado_at'] > now()->toDateTimeString()
                || ! in_array($ficha['autorizado_por'], self::autoresVigentes(), true) => 'autor_sin_permiso',
            default => null,
        };

        return ['visible' => $motivo === null, 'motivo' => $motivo];
    }

    /**
     * Igual que {@see diagnostico()} a partir del curso y su ficha (cargada o no).
     *
     * @return array{visible: bool, motivo: 'curso_eliminado'|'curso_inactivo'|'no_publicada'|'programada'|'vencida'|'catalogo_apagado'|'autor_sin_permiso'|null}
     */
    public static function diagnosticoDe(Curso $curso, ?CursoPublicacion $ficha): array
    {
        return self::diagnostico($curso->trashed(), (string) $curso->estado, $ficha === null ? null : [
            'publicada' => (bool) $ficha->publicada,
            'vigente_desde' => $ficha->vigente_desde->toDateString(),
            'vigente_hasta' => $ficha->vigente_hasta->toDateString(),
            'autorizado_por' => $ficha->autorizado_por === null ? null : Entrada::entero($ficha->autorizado_por),
            'autorizado_at' => $ficha->autorizado_at?->toDateTimeString(),
        ]);
    }

    /** @return list<stdClass> */
    private function consultarFilas(bool $autorizacionActual): array
    {
        // Un despliegue sin esta migración nunca convierte datos administrativos en públicos.
        if (! Schema::hasTable('curso_publicaciones')) {
            return [];
        }
        $hoy = now('America/Lima')->toDateString();

        $consulta = DB::table('curso_publicaciones as p')->join('cursos as c', 'c.id', '=', 'p.curso_id')
            ->where('p.publicada', true)->where('c.estado', 'activo')->whereNull('c.deleted_at')
            ->whereDate('p.vigente_desde', '<=', $hoy)->whereDate('p.vigente_hasta', '>=', $hoy)
            ->orderBy('p.titulo')->orderBy('p.id');
        if ($autorizacionActual) {
            // La futura web exige la misma procedencia vigente que el exportador del Sprint 16.
            // vigentes() conserva su contrato anterior para no cambiar el chatbot PHP.
            try {
                $autores = User::permission('cursos.publicar')->select('users.id');
            } catch (PermissionDoesNotExist) {
                return [];
            }
            $consulta->whereNotNull('p.autorizado_at')->where('p.autorizado_at', '<=', now())
                ->whereIn('p.autorizado_por', $autores);
        }

        $columnas = ['p.titulo', 'p.resumen', 'p.modalidad', 'p.horario', 'p.inscripcion', 'p.vigente_desde', 'p.vigente_hasta'];
        if ($autorizacionActual) {
            $columnas = [...$columnas, 'p.id', 'p.imagen_ruta', 'p.fecha_inicio', 'p.duracion', 'p.certificacion', 'p.temario'];
        }

        return array_values($consulta->get($columnas)->all());
    }
}
