<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class AuditoriaController extends Controller
{
    public function index(Request $request): Response
    {
        $this->exigirPermiso($request, 'auditoria.ver');

        $accion = trim((string) $request->query('accion', ''));

        $logs = AuditLog::query()
            ->with('user:id,name,email')
            ->when($accion !== '', fn ($q) => $q->where('accion', 'like', "%{$accion}%"))
            ->latest('created_at')
            ->paginate(25)
            ->withQueryString();

        return Inertia::render('Panel/Auditoria/Index', [
            'logs' => $logs,
            'filtros' => ['accion' => $accion],
        ]);
    }
}
