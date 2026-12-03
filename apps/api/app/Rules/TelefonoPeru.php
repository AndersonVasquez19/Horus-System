<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Teléfono móvil peruano de 9 dígitos iniciando en 9.
 * Cuando $permitirPrefijo es true, acepta espacios, guiones y prefijo opcional +51/51 al escribir.
 */
class TelefonoPeru implements ValidationRule
{
    public function __construct(
        private readonly bool $permitirPrefijo = true,
    ) {}

    public static function normalizar(string $valor): string
    {
        $limpio = preg_replace('/[\s\-()]+/', '', trim($valor)) ?? '';

        if (str_starts_with($limpio, '+51') && strlen($limpio) === 12) {
            return substr($limpio, 3);
        }

        if (str_starts_with($limpio, '51') && strlen($limpio) === 11) {
            return substr($limpio, 2);
        }

        return $limpio;
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (! is_string($value)) {
            $fail('Ingresa un teléfono peruano válido de 9 dígitos que inicie con 9.');

            return;
        }

        $comparar = $this->permitirPrefijo ? self::normalizar($value) : trim($value);

        if (! preg_match('/\A9\d{8}\z/D', $comparar)) {
            $fail('Ingresa un teléfono peruano válido de 9 dígitos que inicie con 9.');
        }
    }
}
