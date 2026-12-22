<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Http\Controllers\Controller;
use App\Jobs\EnviarCorreoAvisoJob;
use App\Models\MensajeContacto;
use App\Models\Reclamacion;
use App\Models\ReclamacionHistorial;
use App\Support\Auditoria;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Inertia\Inertia;
use Inertia\Response;

final class ReclamacionController extends Controller
{
    public function index(Request $request): Response
    {
        $this->exigirPermiso($request, 'reclamaciones.ver');

        $estado = (string) $request->query('estado', '');
        $busqueda = trim((string) $request->query('busqueda', ''));

        $reclamaciones = Reclamacion::query()
            ->with('asignadoA:id,name')
            ->when(in_array($estado, ['recibida', 'en_revision', 'respondida', 'cerrada'], true), fn ($q) => $q->where('estado', $estado))
            ->when($busqueda !== '', fn ($q) => $q->where(fn ($w) => $w
                ->where('codigo', 'like', "%{$busqueda}%")
                ->orWhere('consumidor_nombre', 'like', "%{$busqueda}%")
                ->orWhere('consumidor_documento', 'like', "%{$busqueda}%")))
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Panel/Reclamaciones/Index', [
            'reclamaciones' => $reclamaciones,
            'filtros' => ['estado' => $estado, 'busqueda' => $busqueda],
        ]);
    }

    public function show(Request $request, string $identificador): Response
    {
        $this->exigirPermiso($request, 'reclamaciones.ver');

        $reclamacion = Reclamacion::query()
            ->where('identificador', $identificador)
            ->with(['asignadoA:id,name', 'historial.user:id,name'])
            ->firstOrFail();

        return Inertia::render('Panel/Reclamaciones/Show', [
            'reclamacion' => $reclamacion,
        ]);
    }

    public function responder(Request $request, string $identificador): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'reclamaciones.responder');

        $datos = $request->validate([
            'respuesta' => ['required', 'string', 'min:10', 'max:4000'],
            'estado' => ['required', 'in:en_revision,respondida,cerrada'],
        ]);

        $reclamacion = Reclamacion::where('identificador', $identificador)->firstOrFail();
        $reclamacion->update([
            'respuesta' => $datos['respuesta'],
            'estado' => $datos['estado'],
            'respondida_at' => in_array($datos['estado'], ['respondida', 'cerrada'], true) ? now() : $reclamacion->respondida_at,
        ]);

        ReclamacionHistorial::create([
            'reclamacion_id' => $reclamacion->id,
            'user_id' => $user->id,
            'accion' => 'estado_'.$datos['estado'],
            'nota' => $datos['respuesta'],
            'created_at' => now(),
        ]);

        Auditoria::registrar('reclamacion_actualizada', 'reclamacion', $reclamacion->codigo, "Estado: {$datos['estado']}");

        if ((bool) config('reclamaciones.mail_enabled', false) && in_array($datos['estado'], ['respondida', 'cerrada'], true)) {
            EnviarCorreoAvisoJob::dispatch(
                'reclamacion_respuesta',
                $reclamacion->consumidor_email,
                $reclamacion->identificador,
                "reclamacion-respuesta-{$reclamacion->identificador}-{$datos['estado']}",
                esAcuse: false
            );
        }

        return back()->with('success', 'Hoja de reclamación actualizada.');
    }

    public function pdf(Request $request, string $identificador): HttpResponse
    {
        $this->exigirPermiso($request, 'reclamaciones.ver');

        $reclamacion = Reclamacion::where('identificador', $identificador)->firstOrFail();

        $pdf = Pdf::loadView('pdf.hoja-reclamacion', [
            'reclamacion' => $reclamacion,
            'empresa' => config('academico.empresa'),
        ]);

        return $pdf->stream("reclamacion-{$reclamacion->codigo}.pdf");
    }

    public function mensajes(Request $request): Response
    {
        $this->exigirPermiso($request, 'reclamaciones.ver');

        $estado = (string) $request->query('estado', '');
        $mensajes = MensajeContacto::query()
            ->with('atendidoPor:id,name')
            ->when(in_array($estado, ['nuevo', 'atendido'], true), fn ($q) => $q->where('estado', $estado))
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Panel/Mensajes/Index', [
            'mensajes' => $mensajes,
            'filtros' => ['estado' => $estado],
        ]);
    }

    public function atenderMensaje(Request $request, string $identificador): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'reclamaciones.gestionar');

        $datos = $request->validate(['nota_atencion' => ['nullable', 'string', 'max:255']]);
        $msg = MensajeContacto::where('identificador', $identificador)->firstOrFail();
        $msg->update([
            'estado' => 'atendido',
            'atendido_por' => $user->id,
            'atendido_at' => now(),
            'nota_atencion' => $datos['nota_atencion'] ?? null,
        ]);

        return back()->with('success', 'Mensaje marcado como atendido.');
    }
}
