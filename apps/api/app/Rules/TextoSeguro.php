<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Rechaza delimitadores HTML (<, >) y caracteres de control Unicode.
 * En modo multilínea permite saltos de línea (\n, \r) y tabulaciones (\t).
 */
class TextoSeguro implements ValidationRule
{
    public function __construct(
        private readonly bool $multilinea = false,
    ) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value)) {
            $fail('El valor contiene caracteres no permitidos.');

            return;
        }

        if (preg_match('/[<>]/u', $value)) {
            $fail('No se permiten los caracteres < ni >.');

            return;
        }

        $patronControl = $this->multilinea
            ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u'
            : '/[\x00-\x1F\x7F]/u';

        if (preg_match($patronControl, $value)) {
            $fail('El valor contiene caracteres de control no permitidos.');
        }
    }
}
