<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;

final class DesbloquearUsuario extends Command
{
    protected $signature = 'horus:desbloquear-usuario {email}';

    protected $description = 'Desbloquea una cuenta bloqueada por intentos fallidos';

    public function handle(): int
    {
        $user = User::where('email', strtolower(trim((string) $this->argument('email'))))->first();
        if ($user === null) {
            $this->error('Usuario no encontrado.');

            return self::FAILURE;
        }

        $user->update(['bloqueado_hasta' => null, 'estado' => 'activo']);
        $this->info("Cuenta {$user->email} desbloqueada.");

        return self::SUCCESS;
    }
}
