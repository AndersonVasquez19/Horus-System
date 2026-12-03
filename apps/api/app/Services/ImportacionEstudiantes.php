<?php

declare(strict_types=1);

namespace App\Services;

use App\Http\Requests\StoreEstudianteRequest;
use App\Models\AuditLog;
use App\Models\Estudiante;
use App\Models\User;
use App\Support\Email;
use App\Support\LectorPlanilla;
use App\Support\SafeSpreadsheet;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Unique;
use PhpOffice\PhpSpreadsheet\Shared\Date;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Throwable;

/**
 * Importación de estudiantes desde Excel (auditoría de las secciones académicas, 30/11/2026).
 *
 * Dos pasos sobre el mismo archivo: **vista previa** (no escribe nada y devuelve la huella del archivo) y **confirmación**
 * (exige esa huella, vuelve a analizar y nunca confía en la vista previa). No se guarda el archivo ni sus datos entre pasos.
 *
 * Cada fila se valida con las mismas reglas del alta manual ({@see StoreEstudianteRequest}). Un DNI ya registrado se omite:
 * importar **no modifica** estudiantes existentes. Las filas con error no frenan a las demás.
 *
 * Planilla: primera hoja con encabezados `dni`, `nombres`, `apellidos`, `email`, `telefono`, `fecha_nacimiento`, `direccion`
 * (obligatorios los tres primeros). Tope de {@see self::MAX_FILAS} filas y 1 MB.
 *
 * @phpstan-type Fila array{fila: int, dni: string, nombres: string, apellidos: string, email: string, telefono: string, fecha_nacimiento: string, direccion: string}
 * @phpstan-type Resultado array{fila: int, dni: string, nombre: string, accion: string, motivo: string|null}
 */
final class ImportacionEstudiantes
{
    public const MAX_FILAS = 1000;

    public const CREAR = 'crear';

    public const OMITIR = 'omitir';

    public const ERROR = 'error';

    private const COLUMNAS = ['dni', 'nombres', 'apellidos', 'email', 'telefono', 'fecha_nacimiento', 'direccion'];

    private const OBLIGATORIAS = ['dni', 'nombres', 'apellidos'];

    public function __construct(private readonly GestionEstudiantes $estudiantes) {}

    /** Escribe la planilla modelo (encabezados y una fila de ejemplo). */
    public function escribirPlantilla(string $archivo): void
    {
        $libro = new Spreadsheet;
        try {
            $hoja = $libro->getActiveSheet();
            $hoja->setTitle('Estudiantes');
            SafeSpreadsheet::writeRow($hoja, 1, self::COLUMNAS);
            SafeSpreadsheet::writeRow($hoja, 2, ['12345678', 'María', 'Quispe Rojas', 'maria@example.com', '987654321', '1995-04-23', 'Jr. Ejemplo 123, Cajamarca']);
            $writer = new Xlsx($libro);
            $writer->setPreCalculateFormulas(false);
            $writer->save($archivo);
        } finally {
            $libro->disconnectWorksheets();
        }
    }

    /** @return list<Fila> */
    public function leer(string $ruta): array
    {
        [$indices, $matriz] = LectorPlanilla::leer($ruta, self::COLUMNAS);
        foreach (self::OBLIGATORIAS as $columna) {
            if (! isset($indices[$columna])) {
                LectorPlanilla::rechazar('La primera fila debe tener los encabezados «dni», «nombres» y «apellidos» (usa la planilla modelo).');
            }
        }

        $filas = [];
        foreach ($matriz as $n => $celdas) {
            $fila = ['fila' => $n + 2];
            foreach (self::COLUMNAS as $columna) {
                $valor = isset($indices[$columna]) ? ($celdas[$indices[$columna]] ?? null) : null;
                $fila[$columna] = $columna === 'fecha_nacimiento' ? $this->fecha($valor) : LectorPlanilla::texto($valor, $columna === 'dni');
            }
            if ($fila['dni'] === '' && $fila['nombres'] === '' && $fila['apellidos'] === '') {
                continue;
            }
            $filas[] = $fila;
            if (count($filas) > self::MAX_FILAS) {
                LectorPlanilla::rechazar('La planilla admite hasta '.self::MAX_FILAS.' filas por carga.');
            }
        }
        if ($filas === []) {
            LectorPlanilla::rechazar('La planilla no tiene filas con datos.');
        }

        /** @var list<Fila> $filas */
        return $filas;
    }

    /**
     * Analiza cada fila sin escribir.
     *
     * @param  list<Fila>  $filas
     * @return array{resumen: array<string, int>, filas: list<Resultado>}
     */
    public function analizar(array $filas): array
    {
        $resultados = array_map(fn (array $r): array => $r['resultado'], $this->evaluarTodas($filas));

        return ['resumen' => $this->contar($resultados, [self::CREAR, self::OMITIR, self::ERROR]), 'filas' => $resultados];
    }

    /**
     * Crea los estudiantes de las filas válidas en una sola transacción. Una fila que choque (alta simultánea) se informa
     * sin deshacer las demás.
     *
     * @param  list<Fila>  $filas
     * @return array{resumen: array<string, int>, filas: list<Resultado>}
     */
    public function confirmar(User $actor, array $filas): array
    {
        return DB::transaction(function () use ($actor, $filas): array {
            $resultados = [];
            foreach ($this->evaluarTodas($filas) as $evaluada) {
                $resultado = $evaluada['resultado'];
                if ($evaluada['datos'] !== null) {
                    try {
                        DB::transaction(fn () => $this->estudiantes->crear($evaluada['datos'], (int) $actor->id));
                        $resultado['accion'] = 'creado';
                    } catch (QueryException) {
                        [$resultado['accion'], $resultado['motivo']] = [self::ERROR, 'Conflicto de unicidad (DNI o correo ya registrado).'];
                    }
                }
                $resultados[] = $resultado;
            }
            $resumen = $this->contar($resultados, ['creado', self::OMITIR, self::ERROR]);

            // Sin datos personales: solo cantidades.
            AuditLog::record('estudiantes_importados', Estudiante::class, null, [
                'filas' => count($filas), 'creados' => $resumen['creado'], 'omitidos' => $resumen[self::OMITIR], 'con_error' => $resumen[self::ERROR],
            ], $actor->id);

            return ['resumen' => $resumen, 'filas' => $resultados];
        });
    }

    /**
     * @param  list<Fila>  $filas
     * @return list<array{resultado: Resultado, datos: array<string, mixed>|null}>
     */
    private function evaluarTodas(array $filas): array
    {
        $normalizadas = array_map(fn (array $f): array => $this->normalizar($f), $filas);

        // Una sola consulta por columna única, en lugar de dos por fila.
        $existentes = Estudiante::withTrashed()->whereIn('dni', array_column($normalizadas, 'dni'))->get(['dni', 'deleted_at'])->keyBy('dni');
        $correos = array_values(array_filter(array_column($normalizadas, 'email')));
        $correosUsados = $correos === [] ? [] : array_flip(
            Estudiante::withTrashed()->whereIn(DB::raw('lower(email)'), $correos)->pluck('email')->map(fn ($c): string => Email::normalize($c))->all(),
        );

        $peticion = new StoreEstudianteRequest;
        // La unicidad se comprueba arriba, de una sola vez.
        $reglas = array_map(
            fn (array $lista): array => array_values(array_filter($lista, fn ($regla): bool => ! $regla instanceof Unique)),
            $peticion->rules(),
        );

        $dniVistos = [];
        $correosVistos = [];
        $salida = [];

        foreach ($filas as $i => $fila) {
            $datos = $normalizadas[$i];
            $dni = (string) $datos['dni'];
            $resultado = ['fila' => $fila['fila'], 'dni' => $dni, 'nombre' => trim($fila['nombres'].' '.$fila['apellidos']), 'accion' => self::ERROR, 'motivo' => null];
            $validador = Validator::make($datos, $reglas, $peticion->messages());
            $correo = is_string($datos['email']) ? $datos['email'] : '';
            $existente = $existentes->get($dni);

            if (isset($dniVistos[$dni]) && $dni !== '') {
                $resultado['motivo'] = 'El DNI se repite en la planilla.';
            } elseif ($existente !== null) {
                [$resultado['accion'], $resultado['motivo']] = [self::OMITIR, $existente->trashed()
                    ? 'Ya existe como estudiante eliminado: restáuralo desde el listado.'
                    : 'Ya está registrado; no se modifica.'];
            } elseif ($validador->fails()) {
                $resultado['motivo'] = implode(' ', array_slice($validador->errors()->all(), 0, 3));
            } elseif ($correo !== '' && isset($correosVistos[$correo])) {
                $resultado['motivo'] = 'El correo se repite en otra fila de la planilla.';
            } elseif ($correo !== '' && isset($correosUsados[$correo])) {
                $resultado['motivo'] = 'Este email ya está registrado.';
            } else {
                $resultado['accion'] = self::CREAR;
            }

            $dniVistos[$dni] = true;
            if ($resultado['accion'] === self::CREAR && $correo !== '') {
                $correosVistos[$correo] = true;
            }
            $salida[] = ['resultado' => $resultado, 'datos' => $resultado['accion'] === self::CREAR ? $datos : null];
        }

        return $salida;
    }

    /**
     * Misma normalización que el alta manual; un campo opcional vacío queda en null.
     *
     * @param  Fila  $f
     * @return array<string, string|null>
     */
    private function normalizar(array $f): array
    {
        $opcional = fn (string $v): ?string => $v === '' ? null : $v;

        return [
            'dni' => trim($f['dni']),
            'nombres' => trim($f['nombres']),
            'apellidos' => trim($f['apellidos']),
            'email' => $opcional(Email::normalize($f['email'])),
            'telefono' => $opcional(preg_replace('/[\s\-]+/', '', $f['telefono']) ?? ''),
            'fecha_nacimiento' => $opcional($f['fecha_nacimiento']),
            'direccion' => $opcional(trim($f['direccion'])),
            'estado' => 'activo',
        ];
    }

    /** Admite una celda de fecha de Excel, `AAAA-MM-DD` o `DD/MM/AAAA`; otro texto se deja tal cual para que lo rechace la regla. */
    private function fecha(mixed $valor): string
    {
        if (is_int($valor) || is_float($valor)) {
            try {
                return Date::excelToDateTimeObject((float) $valor)->format('Y-m-d');
            } catch (Throwable) {
                return (string) $valor;
            }
        }
        $texto = LectorPlanilla::texto($valor);
        if (preg_match('#\A(\d{1,2})/(\d{1,2})/(\d{4})\z#', $texto, $p) === 1 && checkdate((int) $p[2], (int) $p[1], (int) $p[3])) {
            return sprintf('%04d-%02d-%02d', (int) $p[3], (int) $p[2], (int) $p[1]);
        }

        return $texto;
    }

    /**
     * @param  list<Resultado>  $resultados
     * @param  list<string>  $acciones
     * @return array<string, int>
     */
    private function contar(array $resultados, array $acciones): array
    {
        $resumen = array_fill_keys($acciones, 0);
        foreach ($resultados as $r) {
            $resumen[$r['accion']] = ($resumen[$r['accion']] ?? 0) + 1;
        }

        return $resumen;
    }
}
