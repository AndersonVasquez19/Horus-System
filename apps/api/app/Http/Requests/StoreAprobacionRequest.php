<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\AprobacionInterna;
use App\Rules\TextoSeguro;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\In;

class StoreAprobacionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $datos = [];
        foreach (['titulo', 'descripcion', 'comentario', 'referencia'] as $campo) {
            if ($this->has($campo) && is_string($this->input($campo))) {
                $limpio = trim($this->input($campo));
                $datos[$campo] = $campo === 'titulo' ? $limpio : ($limpio === '' ? null : $limpio);
            }
        }
        if ($datos !== []) {
            $this->merge($datos);
        }
    }

    /**
     * @return array<string, list<string|In|ValidationRule>>
     */
    public function rules(): array
    {
        return [
            'titulo' => ['required', 'string', 'min:3', 'max:255', new TextoSeguro],
            'tipo' => ['required', 'string', Rule::in(AprobacionInterna::TIPOS_PERMITIDOS)],
            'descripcion' => ['nullable', 'string', 'max:5000', new TextoSeguro(multilinea: true)],
            // Se validan por compatibilidad con clientes previos, pero se ignoran: el solicitante es la sesión
            // y el aprobador solo se fija al decidir.
            'solicitante_id' => ['nullable', 'integer', 'exists:users,id'],
            'aprobador_id' => ['nullable', 'integer', 'exists:users,id'],
            'comentario' => ['nullable', 'string', 'max:2000', new TextoSeguro(multilinea: true)],
            'referencia' => ['nullable', 'string', 'max:255', new TextoSeguro],
            'estado' => ['nullable', 'in:pendiente,aprobado,rechazado'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'tipo.in' => 'Selecciona un tipo de solicitud válido (compra u operativo).',
        ];
    }
}
