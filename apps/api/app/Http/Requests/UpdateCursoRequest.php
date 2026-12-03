<?php

namespace App\Http\Requests;

use App\Models\Curso;
use App\Rules\TextoSeguro;
use App\Support\Entrada;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\In;
use Illuminate\Validation\Rules\Unique;
use Illuminate\Validation\Validator;

class UpdateCursoRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $datos = [];
        if ($this->has('codigo') && is_string($this->input('codigo'))) {
            $datos['codigo'] = strtoupper(trim($this->input('codigo')));
        }
        foreach (['nombre', 'descripcion', 'horario'] as $campo) {
            if ($this->has($campo) && is_string($this->input($campo))) {
                $datos[$campo] = trim($this->input($campo));
            }
        }
        if ($datos !== []) {
            $this->merge($datos);
        }
    }

    /** @return array<string, list<string|Unique|In|ValidationRule>> */
    public function rules(): array
    {
        $curso = $this->route('curso');
        $id = $curso instanceof Curso ? $curso->id : null;

        return [
            'codigo' => ['required', 'string', 'min:2', 'max:20', 'regex:/\A[A-Z0-9_\-]+\z/', Rule::unique('cursos', 'codigo')->ignore($id)],
            'nombre' => ['required', 'string', 'min:3', 'max:150', new TextoSeguro],
            'descripcion' => ['required', 'string', 'min:10', 'max:5000', new TextoSeguro(multilinea: true)],
            'categoria' => ['required', Rule::in(['tecnologia', 'educacion', 'salud', 'gestion', 'otros'])],
            'duracion_horas' => ['required', 'integer', 'min:1', 'max:'.StoreCursoRequest::DURACION_HORAS_MAXIMA],
            'precio' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999.99'],
            'modalidad' => ['required', Rule::in(['presencial', 'semipresencial', 'virtual', 'hibrido'])],
            'horario' => ['required', 'string', 'min:3', 'max:100', new TextoSeguro],
            'enlace_grupo_whatsapp' => ['nullable', 'string', 'max:255', 'regex:/\Ahttps:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,120}\z/'],
            'cupos_maximos' => ['nullable', 'integer', 'min:1', 'max:'.Entrada::entero(config('academico.cupos_maximos', 10))],
            'estado' => ['required', Rule::in(['activo', 'inactivo', 'archivado'])],
        ];
    }

    /** @return list<\Closure(Validator): void> */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                if ($validator->errors()->has('cupos_maximos') || $this->input('cupos_maximos') === null) {
                    return;
                }

                $curso = $this->route('curso');
                if (! $curso instanceof Curso) {
                    return;
                }

                // Las matrículas de una edición ocupan el cupo de la edición, no el del curso.
                $matriculasActivas = $curso->matriculas()
                    ->where('estado', '!=', 'anulada')
                    ->whereNull('convocatoria_id')
                    ->count();

                if (Entrada::entero($this->input('cupos_maximos')) < $matriculasActivas) {
                    $validator->errors()->add(
                        'cupos_maximos',
                        "No puedes reducir los cupos por debajo de las {$matriculasActivas} matrículas activas.",
                    );
                }
            },
        ];
    }

    public function messages(): array
    {
        return [
            'codigo.required' => 'El código del curso es obligatorio.',
            'codigo.min' => 'El código debe tener al menos 2 caracteres.',
            'codigo.max' => 'El código no debe superar los 20 caracteres.',
            'codigo.regex' => 'El código solo puede contener letras, números, guiones y guion bajo.',
            'codigo.unique' => 'Ya existe un curso con este código.',
            'nombre.required' => 'El nombre del curso es obligatorio.',
            'nombre.min' => 'El nombre debe tener al menos 3 caracteres.',
            'nombre.max' => 'El nombre no debe superar los 150 caracteres.',
            'nombre.not_regex' => 'El nombre no puede contener los caracteres < ni >.',
            'descripcion.required' => 'La descripción del curso es obligatoria.',
            'descripcion.max' => 'La descripción no debe superar los 5000 caracteres.',
            'categoria.required' => 'Debes seleccionar una categoría.',
            'categoria.in' => 'La categoría seleccionada no es válida.',
            'duracion_horas.required' => 'La duración del curso es obligatoria.',
            'duracion_horas.integer' => 'La duración debe indicarse en horas enteras.',
            'duracion_horas.min' => 'La duración debe ser de al menos una hora.',
            'duracion_horas.max' => 'La duración indicada supera el máximo permitido.',
            'precio.required' => 'El precio es obligatorio.',
            'precio.numeric' => 'El precio debe ser un número.',
            'precio.decimal' => 'El precio puede tener como máximo 2 decimales.',
            'precio.min' => 'El precio debe ser mayor o igual a 0.',
            'precio.max' => 'El precio no puede superar 99999999.99.',
            'modalidad.required' => 'Debes seleccionar una modalidad.',
            'modalidad.in' => 'La modalidad seleccionada no es válida.',
            'horario.required' => 'El horario del curso es obligatorio.',
            'horario.max' => 'El horario no debe superar los 100 caracteres.',
            'enlace_grupo_whatsapp.max' => 'El enlace del grupo no debe superar los 255 caracteres.',
            'enlace_grupo_whatsapp.regex' => 'El enlace debe pertenecer a un grupo válido de WhatsApp (https://chat.whatsapp.com/…).',
            'cupos_maximos.required' => 'Debes indicar la cantidad de cupos.',
            'cupos_maximos.integer' => 'Los cupos deben ser un número entero.',
            'cupos_maximos.min' => 'Los cupos deben ser al menos 1.',
            'cupos_maximos.max' => 'Un curso admite como máximo '.Entrada::entero(config('academico.cupos_maximos', 10)).' cupos.',
            'estado.required' => 'Debes seleccionar el estado del curso.',
            'estado.in' => 'El estado seleccionado no es válido.',
        ];
    }
}
