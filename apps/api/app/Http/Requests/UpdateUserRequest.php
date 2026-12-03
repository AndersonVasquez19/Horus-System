<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Models\User;
use App\Rules\SoloLetras;
use App\Support\Email;
use App\Support\Entrada;
use App\Support\PasswordPolicy;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rules\Password;

class UpdateUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        Email::normalizeRequest($this);

        if ($this->has('name') && is_string($this->input('name'))) {
            $this->merge(['name' => trim($this->input('name'))]);
        }
    }

    /**
     * @return array<string, list<string|Closure|Password|ValidationRule>>
     */
    public function rules(): array
    {
        $user = $this->route('user');
        $userId = $user instanceof User ? $user->id : null;

        return [
            'name' => ['required', 'string', 'min:2', 'max:120', new SoloLetras('El nombre solo puede contener letras y espacios.')],
            'email' => ['required', 'email:rfc', 'max:255', Email::uniqueRule($userId)],
            'password' => ['nullable', 'string', 'confirmed', PasswordPolicy::rule()],
            'temporal' => ['nullable', 'boolean'],
            'roles' => ['nullable', 'array', 'max:20'],
            'roles.*' => ['string', 'max:100', 'distinct', 'exists:roles,name'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.required' => 'El nombre es obligatorio.',
            'email.required' => 'El correo es obligatorio.',
            'password.confirmed' => 'La confirmación de la contraseña no coincide.',
        ] + PasswordPolicy::messages();
    }
}
