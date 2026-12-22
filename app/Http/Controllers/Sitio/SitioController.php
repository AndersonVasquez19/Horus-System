<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sitio;

use App\Domain\Academico\CatalogoPublicoService;
use App\Domain\Reclamaciones\ReclamacionService;
use App\Http\Controllers\Controller;
use App\Models\Convocatoria;
use App\Models\Curso;
use App\Models\MensajeContacto;
use App\Models\NotificacionInterna;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

final class SitioController extends Controller
{
    public function __construct(private readonly CatalogoPublicoService $catalogo) {}

    public function inicio(): Response
    {
        return Inertia::render('Sitio/Inicio', [
            'cursos' => $this->catalogo->cursosVigentes()->take(6)->values(),
        ]);
    }

    public function quienesSomos(): Response
    {
        return Inertia::render('Sitio/QuienesSomos');
    }

    public function galeria(): Response
    {
        return Inertia::render('Sitio/Galeria');
    }

    public function contactos(): Response
    {
        return Inertia::render('Sitio/Contactos');
    }

    public function enviarContacto(Request $request): RedirectResponse
    {
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:160'],
            'telefono' => ['nullable', 'string', 'max:25'],
            'asunto' => ['required', 'string', 'max:160'],
            'mensaje' => ['required', 'string', 'min:10', 'max:2000'],
        ]);

        $msg = MensajeContacto::create($datos);

        NotificacionInterna::create([
            'tipo' => 'info',
            'titulo' => 'Nuevo mensaje de contacto',
            'mensaje' => "De {$msg->nombre}: {$msg->asunto}",
            'enlace' => '/admin/mensajes',
            'audiencia' => 'admin',
        ]);

        return back()->with('success', '¡Gracias por escribirnos! Un asesor te responderá muy pronto.');
    }

    public function cursos(): Response
    {
        return Inertia::render('Sitio/Educacion/Cursos', [
            'cursos' => $this->catalogo->cursosVigentes()->values(),
        ]);
    }

    public function cursoDetalle(string $slug): Response
    {
        $hoy = now('America/Lima')->toDateString();

        $curso = Curso::query()
            ->where('slug', $slug)
            ->where('estado', 'activo')
            ->whereHas('publicacion', function ($q) use ($hoy): void {
                $q->where('publicado', true)
                    ->where(fn ($w) => $w->whereNull('vigente_desde')->orWhere('vigente_desde', '<=', $hoy))
                    ->where(fn ($w) => $w->whereNull('vigente_hasta')->orWhere('vigente_hasta', '>=', $hoy));
            })
            ->with([
                'publicacion',
                'convocatorias' => fn ($q) => $q
                    ->whereIn('estado', ['abierta', 'en_curso'])
                    ->orderBy('fecha_inicio')
                    ->select(['id', 'curso_id', 'codigo', 'nombre', 'modalidad', 'estado', 'fecha_inicio', 'fecha_fin', 'cupos_maximos', 'cupos_ocupados']),
            ])
            ->firstOrFail();

        $pub = $curso->publicacion;

        return Inertia::render('Sitio/Educacion/CursoDetalle', [
            'curso' => [
                'slug' => $curso->slug,
                'titulo' => $pub !== null ? $pub->titulo_publico : $curso->nombre,
                'resumen' => $pub !== null ? $pub->resumen : '',
                'descripcion' => $pub?->descripcion_publica ?: $curso->descripcion,
                'modalidad' => $pub !== null ? $pub->modalidad_publica : $curso->modalidad,
                'duracion' => $pub?->duracion_texto ?: "{$curso->duracion_horas} horas",
                'inicio' => $pub?->inicio_texto,
                'horario' => $pub?->horario_texto,
                'certificacion' => $pub?->certificacion_texto ?: 'Certificado físico y digital verificable con código QR',
                'temario' => $pub?->temario,
                'imagen_url' => $pub?->imagen_ruta ? '/storage/'.$pub->imagen_ruta : null,
                'vigente_hasta' => $pub?->vigente_hasta?->toDateString(),
            ],
            'ediciones' => $curso->convocatorias->map(fn (Convocatoria $c): array => [
                'codigo' => $c->codigo,
                'nombre' => $c->nombre,
                'modalidad' => $c->modalidad,
                'estado' => $c->estado,
                'fecha_inicio' => $c->fecha_inicio->toDateString(),
                'fecha_fin' => $c->fecha_fin->toDateString(),
                'cupos_disponibles' => $c->cuposDisponibles(),
            ])->values(),
        ]);
    }

    public function capacitaciones(): Response
    {
        return Inertia::render('Sitio/Educacion/Capacitaciones');
    }

    public function asesoramiento(): Response
    {
        return Inertia::render('Sitio/Educacion/Asesoramiento');
    }

    public function edicion(string $codigo): Response
    {
        $conv = Convocatoria::query()
            ->with(['curso:id,nombre,slug,duracion_horas', 'horarios'])
            ->where('codigo', $codigo)
            ->whereIn('estado', ['abierta', 'en_curso', 'finalizada'])
            ->firstOrFail();

        return Inertia::render('Sitio/Edicion', [
            'edicion' => [
                'codigo' => $conv->codigo,
                'nombre' => $conv->nombre,
                'curso' => $conv->curso->nombre,
                'modalidad' => $conv->modalidad,
                'estado' => $conv->estado,
                'fecha_inicio' => $conv->fecha_inicio->toDateString(),
                'fecha_fin' => $conv->fecha_fin->toDateString(),
                'duracion_horas' => $conv->curso->duracion_horas,
                'horarios' => $conv->horarios->map(fn ($h) => [
                    'dia' => $h->dia,
                    'hora_inicio' => substr((string) $h->hora_inicio, 0, 5),
                    'hora_fin' => substr((string) $h->hora_fin, 0, 5),
                ])->values(),
            ],
        ]);
    }

    public function preguntasFrecuentes(): Response
    {
        return Inertia::render('Sitio/Legales/PreguntasFrecuentes');
    }

    public function libroReclamaciones(): Response
    {
        return Inertia::render('Sitio/Legales/LibroReclamaciones', [
            'habilitado' => (bool) config('reclamaciones.enabled', true),
        ]);
    }

    public function enviarReclamacion(Request $request, ReclamacionService $service): RedirectResponse
    {
        abort_unless((bool) config('reclamaciones.enabled', true), 404);

        $datos = $request->validate([
            'tipo' => ['required', 'in:reclamo,queja'],
            'consumidor_nombre' => ['required', 'string', 'max:160'],
            'consumidor_documento_tipo' => ['required', 'in:DNI,CE,PASAPORTE'],
            'consumidor_documento' => ['required', 'string', 'max:20'],
            'consumidor_email' => ['required', 'email', 'max:160'],
            'consumidor_telefono' => ['nullable', 'string', 'max:25'],
            'consumidor_direccion' => ['nullable', 'string', 'max:255'],
            'es_menor' => ['boolean'],
            'apoderado_nombre' => ['nullable', 'required_if:es_menor,true', 'string', 'max:160'],
            'bien_tipo' => ['required', 'in:producto,servicio'],
            'monto_reclamado' => ['nullable', 'numeric', 'min:0', 'max:999999.99'],
            'bien_descripcion' => ['required', 'string', 'max:1000'],
            'detalle' => ['required', 'string', 'min:10', 'max:3000'],
            'pedido' => ['required', 'string', 'min:5', 'max:2000'],
        ]);

        $reclamacion = $service->registrarPublica($datos, (string) $request->ip());

        return back()->with('success', "Tu hoja de reclamación fue registrada con el código {$reclamacion->codigo}. Plazo máximo de respuesta: 15 días hábiles.");
    }

    public function politicasPrivacidad(): Response
    {
        return Inertia::render('Sitio/Legales/PoliticasPrivacidad');
    }

    public function politicasDevolucion(): Response
    {
        return Inertia::render('Sitio/Legales/PoliticasDevolucion');
    }

    public function politicasCookies(): Response
    {
        return Inertia::render('Sitio/Legales/PoliticasCookies');
    }
}
