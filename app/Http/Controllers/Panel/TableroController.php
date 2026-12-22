<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Domain\Reportes\ResumenService;
use App\Http\Controllers\Controller;
use Inertia\Inertia;
use Inertia\Response;

final class TableroController extends Controller
{
    public function __invoke(ResumenService $resumen): Response
    {
        return Inertia::render('Panel/Tablero', $resumen->tablero());
    }
}
