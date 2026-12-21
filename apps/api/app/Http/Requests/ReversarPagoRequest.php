<?php

declare(strict_types=1);

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Opciones del reverso de un pago. El motivo lo valida `PagoController::motivo()` (compartido con rechazar y anular);
 * aquí solo `anular_certificado`, que además exige `certificados.anular` (lo comprueba `GestionPagos::reversar`).
 */
class ReversarPagoRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('pagos.reversar') ?? false;
    }

    /** @return array<string, list<string>> */
    public function rules(): array
    {
        return ['anular_certificado' => ['sometimes', 'boolean']];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return ['anular_certificado.boolean' => 'La opción de anular el certificado no es válida.'];
    }

    public function anularCertificado(): bool
    {
        return $this->boolean('anular_certificado');
    }
}
