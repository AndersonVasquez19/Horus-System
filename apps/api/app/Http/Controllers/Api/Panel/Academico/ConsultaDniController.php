<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Exceptions\ConsultaDniException;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Estudiante;
use App\Models\User;
use App\Services\JsonPeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

/**
 * Consulta de DNI para el alta de estudiantes. Solo consulta: no
 * registra a nadie. Next.js muestra los datos, la persona los confirma y recién entonces se registra. Devuelve únicamente
 * los campos necesarios y, si quien consulta puede ver estudiantes, si el DNI ya está registrado (para no duplicar).
 */
final class ConsultaDniController extends Controller implements HasMiddleware
{
    public function __construct(private readonly JsonPeService $jsonPe) {}

    /** @return list<Middleware> */
    public static function middleware(): array
    {
        return [
            // También al editar: corregir los nombres de un estudiante ya registrado con los datos de su DNI.
            new Middleware('permission:estudiantes.crear|estudiantes.editar'),
        ];
    }

    public function __invoke(Request $request): JsonResponse
    {
        $datos = $request->validate(
            // Mismas reglas que el alta del estudiante (StoreEstudianteRequest), incluido el DNI 00000000.
            [
                'dni' => ['required', 'string', 'regex:/\A[0-9]{8}\z/D', 'not_in:00000000'],
                'forzar' => ['sometimes', 'boolean'],
            ],
            [
                'dni.required' => 'El DNI es obligatorio.',
                'dni.string' => 'El DNI debe ser texto de 8 dígitos.',
                'dni.regex' => 'El DNI debe tener exactamente 8 dígitos.',
                'dni.not_in' => 'El DNI no es válido.',
            ],
        );

        /** @var User $usuario */
        $usuario = $request->user();

        // Si el DNI ya es de un estudiante y quien consulta puede verlo (salvo `forzar=true` al editar para refrescar desde JSON.pe),
        // se responde con su ficha local: no hace falta consultar al proveedor externo y la interfaz puede ofrecer abrirla o matricularlo.
        if (! $request->boolean('forzar') && $usuario->can('estudiantes.ver')) {
            $existente = Estudiante::withTrashed()->where('dni', $datos['dni'])->first();
            if ($existente !== null) {
                AuditLog::record('consulta_dni', null, null, ['resultado' => 'registrado'], $usuario->id);

                return response()->json(['data' => [
                    'dni' => $existente->dni,
                    'nombres' => $existente->nombres,
                    'apellidos' => $existente->apellidos,
                    'ya_registrado_como_estudiante' => true,
                    'estudiante_id' => $existente->id,
                    'estudiante_eliminado' => $existente->trashed(),
                    'estudiante_activo' => $existente->estado === 'activo' && ! $existente->trashed(),
                ]])->header('Cache-Control', 'no-store, private');
            }
        }

        // Consulta de datos personales a un servicio externo: se audita quién y con qué resultado, nunca el DNI ni los datos.
        try {
            $persona = $this->jsonPe->consultarDni($datos['dni']);
        } catch (ConsultaDniException $e) {
            AuditLog::record('consulta_dni', null, null, ['resultado' => 'error', 'codigo' => $e->codigoError], $usuario->id);

            return response()->json(['message' => $e->getMessage(), 'code' => $e->codigoError], $e->estado)
                ->header('Cache-Control', 'no-store, private');
        }
        AuditLog::record('consulta_dni', null, null, ['resultado' => 'ok'], $usuario->id);
        $respuesta = [
            ...$persona,
            'apellidos' => trim($persona['apellido_paterno'].' '.$persona['apellido_materno']),
        ];
        // Se informa si ya está registrado solo a quien puede consultar estudiantes.
        if ($usuario->can('estudiantes.ver')) {
            $respuesta['ya_registrado_como_estudiante'] = Estudiante::withTrashed()->where('dni', $datos['dni'])->exists();
        }

        return response()->json(['data' => $respuesta])->header('Cache-Control', 'no-store, private');
    }
}
