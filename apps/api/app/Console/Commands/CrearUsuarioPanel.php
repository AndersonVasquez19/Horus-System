<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\User;
use App\Support\Email;
use App\Support\Entrada;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;
use Spatie\Permission\Models\Role;

/**
 * Aprovisiona una cuenta del panel sin credenciales versionadas.
 * La contraseña se pide de forma oculta y nunca se imprime. No modifica cuentas existentes.
 */
class CrearUsuarioPanel extends Command
{
    protected $signature = 'horus:crear-usuario
        {--email= : Correo de la nueva cuenta}
        {--name= : Nombre visible}
        {--rol=admin : Rol del panel (admin, coordinador o secretaria)}';

    protected $description = 'Crea una cuenta del panel administrativo pidiendo la contraseña de forma oculta';

    public function handle(): int
    {
        $rol = (string) $this->option('rol');
        if (! in_array($rol, RolesAndPermissionsSeeder::STAFF_ROLES, true)) {
            $this->error('Rol no válido. Usa: '.implode(', ', RolesAndPermissionsSeeder::STAFF_ROLES).'.');

            return self::FAILURE;
        }

        if (! Role::where('name', $rol)->where('guard_name', 'web')->exists()) {
            $this->error('El rol no existe. Ejecuta antes: php artisan db:seed --class=RolesAndPermissionsSeeder');

            return self::FAILURE;
        }

        $email = Email::normalize(Entrada::texto(($this->option('email') ?: $this->ask('Correo'))));
        $name = trim(Entrada::texto(($this->option('name') ?: $this->ask('Nombre'))));

        // Sin distinguir mayúsculas, como el registro y el panel: una fila histórica con mayúsculas es la misma cuenta.
        if (User::query()->whereRaw('lower(email) = ?', [$email])->exists()) {
            $this->error('Ya existe una cuenta con ese correo. No se modificó.');

            return self::FAILURE;
        }

        $password = Entrada::texto($this->secret('Contraseña (no se mostrará)'));
        $confirmation = Entrada::texto($this->secret('Repite la contraseña'));

        $validator = Validator::make(
            ['email' => $email, 'name' => $name, 'password' => $password, 'password_confirmation' => $confirmation],
            [
                'email' => ['required', 'string', 'email:rfc', 'max:255', Email::uniqueRule(null, 'Ya existe una cuenta con ese correo. No se modificó.')],
                'name' => ['required', 'string', 'min:2', 'max:120', new \App\Rules\SoloLetras('El nombre solo puede contener letras y espacios.')],
                'password' => ['required', 'confirmed', Password::min(12)->letters()->mixedCase()->numbers()->symbols()],
            ],
        );

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $message) {
                $this->error($message);
            }

            return self::FAILURE;
        }

        DB::transaction(function () use ($name, $email, $password, $rol): void {
            $user = User::create(['name' => $name, 'email' => $email, 'password' => $password]);
            // Alta por consola: correo dado por válido para poder entrar con la verificación de registro activa.
            $user->forceFill(['email_verified_at' => now()])->save();
            $user->assignRole($rol);
        });

        $this->info("Cuenta creada con el rol {$rol}.");

        return self::SUCCESS;
    }
}
