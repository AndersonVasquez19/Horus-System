<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\Convocatoria;
use App\Services\ReportesTabulares;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Exists;
use Illuminate\Validation\Rules\In;

class ReportMatriculasRequest extends FormRequest
{
    public function authorize(): bool
    {
        // Los permisos por formato se aplican en el middleware del controlador.
        return true;
    }

    /** @return array<string, list<string|In|Exists>> */
    public function rules(): array
    {
        $estadosPermitidos = match ($this->input('tipo')) {
            'cobranza' => ['pendiente', 'parcial', 'pagada', 'anulada', 'vigente'],
            'ediciones' => Convocatoria::ESTADOS,
            'certificados' => ['emitido', 'anulado'],
            'estudiantes_sin_matricula' => [],
            default => ['pendiente', 'pagada', 'anulada'],
        };

        $comparaConDesde = $this->filled('desde') && is_string($this->input('desde')) ? ['after_or_equal:desde'] : [];

        return [
            'tipo' => ['nullable', Rule::in(['matriculas', 'cobranza', ...array_keys(ReportesTabulares::PERMISOS)])],
            'desde' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:2020-01-01', 'before_or_equal:2035-12-31'],
            'hasta' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:2020-01-01', 'before_or_equal:2035-12-31', ...$comparaConDesde],
            'convocatoria' => ['nullable', 'string', 'uuid', Rule::exists('convocatorias', 'identificador')],
            'busqueda' => ['nullable', 'string', 'max:200'],
            'estado' => ['nullable', Rule::in($estadosPermitidos)],
            'curso_id' => ['nullable', 'integer', Rule::exists('cursos', 'id')],
            'eliminados' => ['nullable', 'boolean'],
            'completo' => ['nullable', 'boolean'],
            'lote' => ['nullable', 'integer', 'min:1', 'max:2147483647'],
        ];
    }

    public function tipo(): string
    {
        $tipo = $this->validated('tipo');

        return is_string($tipo) && $tipo !== '' ? $tipo : 'matriculas';
    }

    /** @return array<string, mixed> */
    public function filters(): array
    {
        $filtros = array_filter(
            $this->safe()->only(['busqueda', 'curso_id', 'estado', 'eliminados', 'desde', 'hasta', 'convocatoria']),
            fn ($value) => $value !== null && $value !== '',
        );

        $tipo = $this->validated('tipo');
        if (is_string($tipo) && $tipo !== '' && $tipo !== 'matriculas') {
            $filtros['tipo'] = $tipo;
        }

        return $filtros;
    }

    public function messages(): array
    {
        return [
            'tipo.in' => 'Selecciona un tipo de reporte válido.',
            'desde.date_format' => 'La fecha inicial debe tener el formato AAAA-MM-DD.',
            'desde.after_or_equal' => 'La fecha inicial no puede ser anterior a 2020.',
            'desde.before_or_equal' => 'La fecha inicial está fuera del rango permitido.',
            'hasta.date_format' => 'La fecha final debe tener el formato AAAA-MM-DD.',
            'hasta.after_or_equal' => 'La fecha final no puede ser anterior a la inicial ni a 2020.',
            'hasta.before_or_equal' => 'La fecha final está fuera del rango permitido.',
            'convocatoria.uuid' => 'Selecciona una convocatoria válida.',
            'convocatoria.exists' => 'La convocatoria seleccionada no existe.',
            'busqueda.string' => 'La búsqueda debe ser un texto.',
            'busqueda.max' => 'La búsqueda no debe superar los 200 caracteres.',
            'estado.in' => 'Selecciona un estado válido.',
            'curso_id.integer' => 'Selecciona un curso válido.',
            'curso_id.exists' => 'El curso seleccionado no existe.',
            'eliminados.boolean' => 'La selección de matrículas eliminadas no es válida.',
            'completo.boolean' => 'La opción de reporte completo no es válida.',
            'lote.integer' => 'El lote debe ser un número entero.',
            'lote.min' => 'El lote debe ser mayor o igual a 1.',
            'lote.max' => 'El lote solicitado está fuera del rango permitido.',
        ];
    }
}
