<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Convocatoria;
use App\Models\ConvocatoriaHorario;
use App\Models\Curso;
use App\Models\ListaEspera;
use App\Models\Matricula;
use App\Models\User;
use App\Support\CodigoSecuencial;
use App\Support\Entrada;
use App\Support\HoraLocal;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Convocatorias y horarios del panel académico (Ola 3, docs/ola3-diseno-datos.md §4.1).
 *
 * Única implementación de las reglas: bloqueo de fila, revisión fuerte `If-Match` (428/412), permiso releído con datos
 * vigentes, estados cerrados (`cerrada` y `cancelada` exigen `convocatorias.cerrar`), código `CNV-AAAA-NNNN` bajo bloqueo,
 * cupos que nunca bajan de lo ocupado y horarios sin solapamiento. La auditoría guarda revisión y estados, nunca textos.
 */
class GestionConvocatorias
{
    /**
     * Con `abrir` verdadero nace `abierta` (mismas reglas que «Abrir siguiente convocatoria»: no se abre un periodo ya
     * terminado); sin él, en `borrador`.
     *
     * @param  array<string, mixed>  $datos  `curso_id`, `modalidad`, fechas, `cupos_maximos` y opcionales `nombre`, `abrir`
     */
    public function crear(Request $request, array $datos): Convocatoria
    {
        return DB::transaction(function () use ($request, $datos): Convocatoria {
            $autor = $this->autorizar($request, 'convocatorias.crear');

            // Las ediciones nuevas son presenciales, virtuales o semipresenciales; «híbrido» solo existe como dato histórico.
            if (! in_array($datos['modalidad'] ?? null, Convocatoria::MODALIDADES_NUEVAS, true)) {
                throw ValidationException::withMessages(['modalidad' => 'Las ediciones nuevas son presenciales, virtuales o semipresenciales.']);
            }

            $curso = Curso::withTrashed()->lockForUpdate()->find(Entrada::entero(($datos['curso_id'] ?? 0)));
            if ($curso === null || $curso->trashed() || $curso->estado !== 'activo') {
                throw ValidationException::withMessages(['curso_id' => 'El curso seleccionado no está disponible.']);
            }

            $abrir = (bool) ($datos['abrir'] ?? false);
            if ($abrir && Entrada::texto($datos['fecha_fin'] ?? '') < HoraLocal::hoy()) {
                throw ValidationException::withMessages(['fecha_fin' => 'No se puede abrir una convocatoria cuyo periodo ya terminó.']);
            }

            $convocatoria = new Convocatoria(array_intersect_key($datos, array_flip(['nombre', 'modalidad', 'fecha_inicio', 'fecha_fin', 'cupos_maximos'])));
            $convocatoria->identificador = (string) Str::uuid();
            $convocatoria->codigo = CodigoSecuencial::siguiente('CNV');
            $convocatoria->curso_id = $curso->id;
            $convocatoria->estado = $abrir ? 'abierta' : 'borrador';
            $convocatoria->cupos_disponibles = $convocatoria->cupos_maximos;
            $convocatoria->revision = 1;
            $convocatoria->save();
            AuditLog::record('convocatoria_creada', Convocatoria::class, $convocatoria->id, ['revision' => 1, 'estado' => $convocatoria->estado], $autor->id);

            return $convocatoria;
        });
    }

    /**
     * Abre una nueva edición copiando curso, modalidad (si es nueva), cupos y horarios de una convocatoria existente.
     *
     * @param  array<string, mixed>  $datos  `fecha_inicio`, `fecha_fin` y opcionales `nombre`, `cupos_maximos`, `abrir`
     */
    public function abrirSiguiente(Request $request, string $identificador, array $datos): Convocatoria
    {
        return DB::transaction(function () use ($request, $identificador, $datos): Convocatoria {
            // Orden de bloqueo igual al de matrículas (curso → edición) para no cruzarse con ellas. El curso de una edición
            // no cambia nunca, así que leerlo antes del bloqueo es seguro.
            abort_unless(preg_match('/\A[0-9a-f-]{36}\z/i', $identificador) === 1, 404);
            $cursoId = Convocatoria::query()->where('identificador', strtolower($identificador))->value('curso_id');
            abort_if($cursoId === null, 404);
            $curso = Curso::withTrashed()->lockForUpdate()->find(Entrada::entero($cursoId));
            $origen = $this->bloquear($identificador);
            $autor = $this->autorizar($request, 'convocatorias.crear');

            if ($curso === null || $curso->trashed() || $curso->estado !== 'activo') {
                throw ValidationException::withMessages(['curso_id' => 'El curso de esta convocatoria ya no está activo o disponible.']);
            }

            $modalidad = $origen->modalidad;
            if (! in_array($modalidad, Convocatoria::MODALIDADES_NUEVAS, true)) {
                throw ValidationException::withMessages(['modalidad' => 'Las ediciones nuevas son presenciales, virtuales o semipresenciales.']);
            }

            $abrir = (bool) ($datos['abrir'] ?? false);
            $fechaFin = Entrada::texto($datos['fecha_fin'] ?? '');
            if ($abrir && $fechaFin < HoraLocal::hoy()) {
                throw ValidationException::withMessages(['fecha_fin' => 'No se puede abrir una convocatoria cuyo periodo ya terminó.']);
            }

            $cupos = isset($datos['cupos_maximos']) ? max(1, Entrada::entero($datos['cupos_maximos'])) : $origen->cupos_maximos;

            $nueva = new Convocatoria([
                'nombre' => array_key_exists('nombre', $datos) ? $datos['nombre'] : $origen->nombre,
                'modalidad' => $modalidad,
                'fecha_inicio' => $datos['fecha_inicio'],
                'fecha_fin' => $fechaFin,
                'cupos_maximos' => $cupos,
            ]);
            $nueva->identificador = (string) Str::uuid();
            $nueva->codigo = CodigoSecuencial::siguiente('CNV');
            $nueva->curso_id = $curso->id;
            $nueva->estado = $abrir ? 'abierta' : 'borrador';
            $nueva->cupos_disponibles = $cupos;
            $nueva->revision = 1;
            $nueva->save();

            $bloques = $origen->horarios()->orderBy('dia_semana')->orderBy('hora_inicio')->get();
            foreach ($bloques as $bloque) {
                $horario = new ConvocatoriaHorario([
                    'dia_semana' => $bloque->dia_semana,
                    'hora_inicio' => $bloque->hora_inicio,
                    'hora_fin' => $bloque->hora_fin,
                ]);
                $horario->convocatoria_id = $nueva->id;
                $horario->save();
            }

            AuditLog::record(
                'convocatoria_siguiente_creada',
                Convocatoria::class,
                $nueva->id,
                ['origen_id' => $origen->id, 'estado' => $nueva->estado, 'bloques' => $bloques->count()],
                $autor->id,
            );

            return $nueva;
        });
    }

    /** @param array<string, mixed> $datos */
    public function actualizar(Request $request, string $identificador, array $datos): Convocatoria
    {
        return DB::transaction(function () use ($request, $identificador, $datos): Convocatoria {
            $convocatoria = $this->bloquear($identificador);
            $autor = $this->autorizar($request, 'convocatorias.editar');
            $this->comprobarRevision($request, $convocatoria);
            abort_unless($convocatoria->estaVigente(), 409, 'Una convocatoria cerrada o cancelada no se edita.');

            $maximoAnterior = $convocatoria->cupos_maximos;
            $convocatoria->fill(array_intersect_key($datos, array_flip(['nombre', 'modalidad', 'fecha_inicio', 'fecha_fin', 'cupos_maximos'])));
            if ($convocatoria->cupos_maximos !== $maximoAnterior) {
                // Los cupos disponibles se mueven con el máximo; nunca quedan por debajo de los ya ocupados.
                $ocupados = $maximoAnterior - $convocatoria->cupos_disponibles;
                if ($convocatoria->cupos_maximos < $ocupados) {
                    throw ValidationException::withMessages(['cupos_maximos' => "Ya hay {$ocupados} cupos ocupados: el máximo no puede ser menor."]);
                }
                $convocatoria->cupos_disponibles = max(0, $convocatoria->cupos_maximos - $ocupados);
            }
            if (! $convocatoria->isDirty()) {
                return $convocatoria;
            }

            // Una convocatoria que admite matrículas no puede terminar en el pasado, y su inicio no se mueve una vez que empezó o
            // tiene matriculados (cambiaría el calendario que ya se les comunicó).
            if ($convocatoria->isDirty('fecha_fin') && in_array($convocatoria->estado, Convocatoria::MATRICULABLES, true)
                && $convocatoria->fecha_fin->toDateString() < HoraLocal::hoy()) {
                throw ValidationException::withMessages(['fecha_fin' => 'Una convocatoria abierta o en curso no puede terminar en una fecha pasada. Ciérrala si ya terminó.']);
            }
            if ($convocatoria->isDirty('fecha_inicio')) {
                $conMatriculas = Matricula::query()->where('convocatoria_id', $convocatoria->id)->where('estado', '!=', 'anulada')->exists();
                if ($convocatoria->estado === 'en_curso' || $conMatriculas) {
                    throw ValidationException::withMessages(['fecha_inicio' => 'No se puede cambiar el inicio de una convocatoria en curso o con matriculados.']);
                }
            }
            if ($convocatoria->isDirty('modalidad') && ! in_array($convocatoria->modalidad, Convocatoria::MODALIDADES_NUEVAS, true)) {
                throw ValidationException::withMessages(['modalidad' => 'No se puede cambiar una convocatoria a una modalidad histórica (semipresencial o híbrida).']);
            }
            $convocatoria->revision++;
            $convocatoria->save();
            AuditLog::record('convocatoria_actualizada', Convocatoria::class, $convocatoria->id, ['revision' => $convocatoria->revision], $autor->id);

            return $convocatoria;
        });
    }

    public function cambiarEstado(Request $request, string $identificador, string $estado): Convocatoria
    {
        if (! in_array($estado, Convocatoria::ESTADOS, true)) {
            throw ValidationException::withMessages(['estado' => 'Estado no permitido.']);
        }

        return DB::transaction(function () use ($request, $identificador, $estado): Convocatoria {
            $convocatoria = $this->bloquear($identificador);
            $autor = $this->autorizar($request, in_array($estado, ['cerrada', 'cancelada'], true) ? 'convocatorias.cerrar' : 'convocatorias.editar');
            $this->comprobarRevision($request, $convocatoria);

            if ($convocatoria->estado === $estado) {
                return $convocatoria;
            }
            abort_unless(in_array($estado, Convocatoria::TRANSICIONES[$convocatoria->estado] ?? [], true), 409, 'Transición no permitida desde el estado actual.');
            if ($estado === 'abierta' && $convocatoria->fecha_fin->toDateString() < HoraLocal::hoy()) {
                throw ValidationException::withMessages(['estado' => 'No se abre una convocatoria cuyo periodo ya terminó.']);
            }

            // Cancelar con matrículas vigentes dejaría estudiantes matriculados en una convocatoria inexistente.
            abort_if($estado === 'cancelada' && $convocatoria->cuposOcupados() > 0, 409,
                'La convocatoria tiene matrículas vigentes: anúlalas o cámbialas antes de cancelarla.');

            $anterior = $convocatoria->estado;
            $convocatoria->estado = $estado;
            $convocatoria->revision++;
            $convocatoria->save();
            $accion = match ($estado) {
                'abierta' => 'convocatoria_abierta',
                'cerrada' => 'convocatoria_cerrada',
                'cancelada' => 'convocatoria_cancelada',
                default => 'convocatoria_estado_cambiado',
            };
            AuditLog::record($accion, Convocatoria::class, $convocatoria->id,
                ['revision' => $convocatoria->revision, 'anterior' => $anterior, 'estado' => $estado], $autor->id);

            return $convocatoria;
        });
    }

    /**
     * Elimina la convocatoria (borrado lógico: desaparece de listados, reportes y de la web, y sus matrículas históricas
     * conservan el vínculo). No se elimina con matrículas vigentes ni con personas en lista de espera: habría estudiantes
     * u otras personas atados a una edición que ya no existe. Exige `convocatorias.cerrar`, como cancelar.
     */
    public function eliminar(Request $request, string $identificador): void
    {
        DB::transaction(function () use ($request, $identificador): void {
            $convocatoria = $this->bloquear($identificador);
            $autor = $this->autorizar($request, 'convocatorias.cerrar');
            $this->comprobarRevision($request, $convocatoria);

            $vigentes = Matricula::query()->where('convocatoria_id', $convocatoria->id)->whereIn('estado', ['pendiente', 'pagada'])->count();
            abort_if($vigentes > 0, 409, 'La convocatoria tiene matrículas vigentes: anúlalas o cámbialas antes de eliminarla.');
            $esperando = ListaEspera::query()->where('convocatoria_id', $convocatoria->id)->where('estado', ListaEspera::ESPERANDO)->count();
            abort_if($esperando > 0, 409, 'La convocatoria tiene personas en lista de espera: quítalas antes de eliminarla.');

            $convocatoria->delete();
            AuditLog::record('convocatoria_eliminada', Convocatoria::class, $convocatoria->id,
                ['revision' => $convocatoria->revision, 'estado' => $convocatoria->estado], $autor->id);
        });
    }

    /**
     * Sustituye todos los bloques de horario de una vez (atómico). No admite dos bloques del mismo día que se solapen.
     *
     * @param  list<array<string, mixed>>  $horarios
     */
    public function sustituirHorarios(Request $request, string $identificador, array $horarios): Convocatoria
    {
        $this->comprobarSolapes($horarios);

        return DB::transaction(function () use ($request, $identificador, $horarios): Convocatoria {
            $convocatoria = $this->bloquear($identificador);
            $autor = $this->autorizar($request, 'convocatorias.editar');
            $this->comprobarRevision($request, $convocatoria);
            abort_unless($convocatoria->estaVigente(), 409, 'Una convocatoria cerrada o cancelada no se edita.');

            $convocatoria->horarios()->delete();
            foreach ($horarios as $bloque) {
                $horario = new ConvocatoriaHorario(array_intersect_key($bloque, array_flip(['dia_semana', 'hora_inicio', 'hora_fin'])));
                $horario->convocatoria_id = $convocatoria->id;
                $horario->save();
            }

            $convocatoria->revision++;
            $convocatoria->save();
            AuditLog::record('horario_modificado', Convocatoria::class, $convocatoria->id,
                ['revision' => $convocatoria->revision, 'bloques' => count($horarios)], $autor->id);

            return $convocatoria;
        });
    }

    /** @param list<array<string, mixed>> $horarios */
    private function comprobarSolapes(array $horarios): void
    {
        if (count($horarios) > Convocatoria::MAX_HORARIOS) {
            throw ValidationException::withMessages(['horarios' => 'Una convocatoria admite hasta '.Convocatoria::MAX_HORARIOS.' bloques de horario.']);
        }
        $porDia = [];
        foreach ($horarios as $i => $bloque) {
            $inicio = Entrada::texto($bloque['hora_inicio']);
            $fin = Entrada::texto($bloque['hora_fin']);
            foreach ($porDia[Entrada::entero($bloque['dia_semana'])] ?? [] as [$otroInicio, $otroFin]) {
                // Dos intervalos se solapan si cada uno empieza antes de que el otro termine (extremos que se tocan no solapan).
                if ($inicio < $otroFin && $otroInicio < $fin) {
                    throw ValidationException::withMessages(["horarios.{$i}.hora_inicio" => 'Este bloque se solapa con otro del mismo día.']);
                }
            }
            $porDia[Entrada::entero($bloque['dia_semana'])][] = [$inicio, $fin];
        }
    }

    /** Bloquea la fila de la convocatoria (dentro de una transacción). */
    public function bloquear(string $identificador): Convocatoria
    {
        abort_unless(preg_match('/\A[0-9a-f-]{36}\z/i', $identificador) === 1, 404);

        return Convocatoria::query()->lockForUpdate()->where('identificador', strtolower($identificador))->firstOrFail();
    }

    public function autorizar(Request $request, string $permiso): User
    {
        $actor = $request->user()?->fresh();
        abort_unless($actor instanceof User && $actor->can($permiso), 403);

        return $actor;
    }

    public function comprobarRevision(Request $request, Convocatoria $convocatoria): void
    {
        $revision = $request->header('If-Match');
        abort_if($revision === null, 428, 'Envía If-Match obtenido del detalle de la convocatoria.');
        if (! preg_match('/\A"convocatoria-[0-9a-f-]{36}-v[1-9][0-9]*"\z/D', $revision)) {
            throw ValidationException::withMessages(['revision' => 'Envía una única revisión fuerte.']);
        }
        abort_unless(hash_equals($convocatoria->etag(), $revision), 412, 'La convocatoria cambió. Relee y revisa antes de continuar.');
    }
}
