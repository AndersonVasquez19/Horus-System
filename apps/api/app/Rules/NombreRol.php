<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Nombre de rol: solo letras Unicode, espacios, guiones y guion bajo,
 * exigiendo al menos una letra (sin números ni símbolos arbitrarios).
 */
class NombreRol implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value)) {
            $fail('El nombre del rol solo puede contener letras, espacios, guiones o guion bajo.');

            return;
        }

        $limpio = trim($value);

        if ($limpio === '' || ! preg_match('/\A[\p{L}\s_-]+\z/u', $limpio) || ! preg_match('/\p{L}/u', $limpio)) {
            $fail('El nombre del rol solo puede contener letras, espacios, guiones o guion bajo.');
        }
    }
}
