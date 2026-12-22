<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;

final class CrearUsuarioPanel extends Command
{
    protected $signature = 'horus:crear-usuario {name} {email} {password} {--role=admin}';

    protected $description = 'Crea un usuario del panel administrativo con un rol asignado';

    public function handle(): int
    {
        $role = (string) $this->option('role');
        if (! in_array($role, RolesAndPermissionsSeeder::STAFF_ROLES, true)) {
            $this->error('Rol inválido. Opciones: '.implode(', ', RolesAndPermissionsSeeder::STAFF_ROLES));

            return self::FAILURE;
        }

        $email = strtolower(trim((string) $this->argument('email')));
        if (User::where('email', $email)->exists()) {
            $this->error("Ya existe una cuenta con el correo {$email}.");

            return self::FAILURE;
        }

        $user = User::create([
            'name' => trim((string) $this->argument('name')),
            'email' => $email,
            'password' => Hash::make((string) $this->argument('password')),
            'estado' => 'activo',
        ]);
        $user->assignRole($role);

        $this->info("Usuario {$email} creado con el rol {$role}.");

        return self::SUCCESS;
    }
}
