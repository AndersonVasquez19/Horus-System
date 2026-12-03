<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Nombre propio de persona: solo letras Unicode, espacios, apóstrofe, guion y punto,
 * exigiendo al menos una letra (rechaza números, símbolos y cadenas como "--" o "..").
 */
class SoloLetras implements ValidationRule
{
    public function __construct(
        private readonly string $mensaje = 'Solo se permiten letras y espacios.',
    ) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value)) {
            $fail($this->mensaje);

            return;
        }

        $limpio = trim($value);

        if ($limpio === '' || ! preg_match('/\A[\p{L}\s\'\-\.]+\z/u', $limpio) || ! preg_match('/\p{L}/u', $limpio)) {
            $fail($this->mensaje);
        }
    }
}
