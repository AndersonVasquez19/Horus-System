<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;

abstract class Controller
{
    protected function exigirPermiso(Request $request, string $permiso): User
    {
        $user = $request->user();
        abort_unless($user instanceof User && $user->can($permiso), 403);

        return $user;
    }
}
