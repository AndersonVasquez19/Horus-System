<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Panel\Academico;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\ImportacionEstudiantes;
use App\Support\LectorPlanilla;
use App\Support\TemporaryExportFile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/** Importación de estudiantes desde Excel: planilla modelo, vista previa y confirmación. Exige `estudiantes.importar`. */
final class ImportacionEstudiantesController extends Controller implements HasMiddleware
{
    private const CABECERAS = ['Cache-Control' => 'no-store, private'];

    public function __construct(private readonly ImportacionEstudiantes $importacion) {}

    /** @return list<Middleware> */
    public static function middleware(): array
    {
        return [new Middleware('permission:estudiantes.importar')];
    }

    public function plantilla(): BinaryFileResponse
    {
        $disco = Storage::disk('local');
        if (! $disco->makeDirectory('exports')) {
            throw new RuntimeException('No se pudo crear el directorio temporal de exportación.');
        }
        $archivo = $disco->path('exports/'.Str::uuid()->toString().'.xlsx');
        $temporal = new TemporaryExportFile($archivo, false);
        $this->importacion->escribirPlantilla($archivo);

        return response()->download($temporal, 'plantilla-estudiantes.xlsx', self::CABECERAS)->deleteFileAfterSend(true);
    }

    public function vistaPrevia(Request $request): JsonResponse
    {
        $ruta = $this->archivo($request);
        $analisis = $this->importacion->analizar($this->importacion->leer($ruta));

        return response()->json(['data' => ['huella' => $this->huella($ruta), ...$analisis]], 200, self::CABECERAS);
    }

    public function confirmar(Request $request): JsonResponse
    {
        $datos = $request->validate(['huella' => ['required', 'string', 'size:64', 'regex:/\A[a-f0-9]{64}\z/i']], [
            'huella.required' => 'Primero revisa la vista previa.',
            'huella.size' => 'Primero revisa la vista previa.',
            'huella.regex' => 'Primero revisa la vista previa.',
        ]);
        $ruta = $this->archivo($request);
        if (! hash_equals($this->huella($ruta), (string) $datos['huella'])) {
            LectorPlanilla::rechazar('El archivo cambió desde la vista previa. Revísalo de nuevo.');
        }
        /** @var User $actor */
        $actor = $request->user();

        return response()->json(['data' => $this->importacion->confirmar($actor, $this->importacion->leer($ruta))], 200, self::CABECERAS);
    }

    /** Ruta del XLSX subido, ya validado como archivo de hasta 1 MB. */
    private function archivo(Request $request): string
    {
        $request->validate(['archivo' => ['required', 'file', 'max:1024', 'extensions:xlsx']], [
            'archivo.required' => 'Adjunta la planilla Excel.',
            'archivo.max' => 'La planilla debe pesar hasta 1 MB.',
            'archivo.extensions' => 'La planilla debe ser un archivo .xlsx.',
        ]);

        return (string) $request->file('archivo')?->getRealPath();
    }

    private function huella(string $ruta): string
    {
        return (string) hash_file('sha256', $ruta);
    }
}
