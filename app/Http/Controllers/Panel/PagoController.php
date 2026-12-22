<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Domain\Finanzas\FinanzasService;
use App\Http\Controllers\Controller;
use App\Models\ComprobantePago;
use App\Models\MetodoPago;
use App\Models\ObligacionPago;
use App\Models\TransaccionPago;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class PagoController extends Controller
{
    public function registrar(Request $request, ObligacionPago $obligacion, FinanzasService $finanzas): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'pagos.registrar');

        /** @var array{metodo_pago_id: int, monto: numeric-string|float|int, referencia?: string|null, fecha_pago: string, observacion?: string|null, confirmar_ahora?: bool} $datos */
        $datos = $request->validate([
            'metodo_pago_id' => ['required', 'integer', 'exists:metodos_pago,id'],
            'monto' => ['required', 'numeric', 'gt:0'],
            'referencia' => ['nullable', 'string', 'max:80'],
            'fecha_pago' => ['required', 'date'],
            'observacion' => ['nullable', 'string', 'max:500'],
            'confirmar_ahora' => ['boolean'],
        ]);

        $metodo = MetodoPago::findOrFail($datos['metodo_pago_id']);
        if ($metodo->requiere_referencia && trim((string) ($datos['referencia'] ?? '')) === '') {
            throw ValidationException::withMessages(['referencia' => "El método {$metodo->nombre} requiere un número de operación o referencia."]);
        }
        if ($metodo->requiere_comprobante && ! $request->hasFile('comprobante')) {
            throw ValidationException::withMessages(['comprobante' => "El método {$metodo->nombre} requiere adjuntar un comprobante."]);
        }

        if ($request->hasFile('comprobante')) {
            $request->validate(['comprobante' => ['file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:4096']]);
        }

        if (! empty($datos['confirmar_ahora']) && ! $user->can('pagos.confirmar')) {
            $datos['confirmar_ahora'] = false;
        }

        $tx = $finanzas->registrarPago($obligacion, $datos, $user->id);

        if ($request->hasFile('comprobante')) {
            $archivo = $request->file('comprobante');
            $ruta = $archivo->store('comprobantes', 'local');
            $tx->comprobantes()->create([
                'ruta' => $ruta,
                'nombre_original' => $archivo->getClientOriginalName(),
                'mime' => (string) $archivo->getClientMimeType(),
                'tamano' => (int) $archivo->getSize(),
                'hash_sha256' => hash_file('sha256', (string) $archivo->getRealPath()) ?: '',
                'subido_por' => $user->id,
            ]);
        }

        return back()->with('success', 'Pago registrado correctamente.');
    }

    public function confirmar(Request $request, TransaccionPago $transaccion, FinanzasService $finanzas): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'pagos.confirmar');
        $finanzas->confirmarTransaccion($transaccion, $user->id);

        return back()->with('success', 'Pago confirmado.');
    }

    public function rechazar(Request $request, TransaccionPago $transaccion, FinanzasService $finanzas): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'pagos.confirmar');
        $datos = $request->validate(['motivo' => ['required', 'string', 'min:3', 'max:255']]);
        $finanzas->rechazarTransaccion($transaccion, $datos['motivo'], $user->id);

        return back()->with('success', 'Pago rechazado.');
    }

    public function reversar(Request $request, TransaccionPago $transaccion, FinanzasService $finanzas): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'pagos.reversar');
        $datos = $request->validate(['motivo' => ['required', 'string', 'min:5', 'max:255']]);
        $finanzas->reversarTransaccion($transaccion, $datos['motivo'], $user->id);

        return back()->with('success', 'Reverso compensatorio registrado.');
    }

    public function reciboPdf(Request $request, ObligacionPago $obligacion): Response
    {
        $this->exigirPermiso($request, 'pagos.ver');
        $obligacion->load(['matricula.estudiante', 'matricula.curso', 'transacciones.metodo']);

        $pdf = Pdf::loadView('pdf.recibo-pago', [
            'obligacion' => $obligacion,
            'empresa' => config('academico.empresa'),
        ]);

        return $pdf->stream("recibo-{$obligacion->matricula->codigo}.pdf");
    }

    public function verComprobante(Request $request, ComprobantePago $comprobante): StreamedResponse
    {
        $this->exigirPermiso($request, 'pagos.ver');
        abort_unless(Storage::disk('local')->exists($comprobante->ruta), 404);

        $safeName = preg_replace('/[^A-Za-z0-9._-]/', '_', $comprobante->nombre_original) ?: 'comprobante';

        return Storage::disk('local')->response($comprobante->ruta, $safeName, [
            'Content-Type' => $comprobante->mime,
            'Cache-Control' => 'no-store, private',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
