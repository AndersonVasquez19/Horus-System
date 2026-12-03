<?php

declare(strict_types=1);

namespace App\Http\Requests;

use App\Rules\NombreRol;
use App\Support\Entrada;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Spatie\Permission\Models\Role;

class UpdateRoleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('name') && is_string($this->input('name'))) {
            $this->merge(['name' => trim($this->input('name'))]);
        }
    }

    /**
     * @return array<string, list<string|ValidationRule>>
     */
    public function rules(): array
    {
        $role = $this->route('role');
        $roleId = $role instanceof Role ? $role->id : '';

        return [
            'name' => ['required', 'string', 'min:2', 'max:100', new NombreRol, 'unique:roles,name,'.$roleId],
            'permissions' => ['nullable', 'array', 'max:300'],
            'permissions.*' => ['string', 'max:100', 'distinct', 'exists:permissions,name'],
        ];
    }
}
