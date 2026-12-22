<?php

declare(strict_types=1);

namespace App\Http\Controllers\Panel;

use App\Http\Controllers\Controller;
use App\Models\Curso;
use App\Models\CursoPublicacion;
use App\Support\Auditoria;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

final class CursoController extends Controller
{
    public function index(Request $request): Response
    {
        $this->exigirPermiso($request, 'cursos.ver');

        $busqueda = trim((string) $request->query('busqueda', ''));
        $estado = (string) $request->query('estado', '');
        $modalidad = (string) $request->query('modalidad', '');

        $cursos = Curso::query()
            ->with('publicacion:id,curso_id,publicado,vigente_hasta')
            ->withCount(['convocatorias', 'matriculas'])
            ->when($busqueda !== '', fn ($q) => $q->where(fn ($w) => $w
                ->where('codigo', 'like', "%{$busqueda}%")
                ->orWhere('nombre', 'like', "%{$busqueda}%")))
            ->when(in_array($estado, ['activo', 'inactivo'], true), fn ($q) => $q->where('estado', $estado))
            ->when(in_array($modalidad, ['presencial', 'virtual', 'semipresencial'], true), fn ($q) => $q->where('modalidad', $modalidad))
            ->latest()
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Panel/Cursos/Index', [
            'cursos' => $cursos,
            'filtros' => ['busqueda' => $busqueda, 'estado' => $estado, 'modalidad' => $modalidad],
        ]);
    }

    public function show(Request $request, Curso $curso): Response
    {
        $this->exigirPermiso($request, 'cursos.ver');

        $curso->load(['publicacion', 'convocatorias.horarios', 'matriculas.estudiante']);

        return Inertia::render('Panel/Cursos/Show', [
            'curso' => $curso,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $this->exigirPermiso($request, 'cursos.crear');

        $datos = $request->validate([
            'codigo' => ['required', 'string', 'max:30', 'unique:cursos,codigo'],
            'nombre' => ['required', 'string', 'max:160'],
            'descripcion' => ['required', 'string', 'min:10', 'max:5000'],
            'modalidad' => ['required', 'in:presencial,virtual,semipresencial'],
            'duracion_horas' => ['required', 'integer', 'min:1', 'max:2000'],
            'precio' => ['required', 'numeric', 'min:0', 'max:99999999.99'],
            'grupo_whatsapp_url' => ['nullable', 'url', 'max:500'],
        ]);

        $curso = Curso::create($datos + [
            'slug' => Str::slug($datos['nombre']).'-'.Str::lower(Str::random(4)),
            'estado' => 'activo',
        ]);

        Auditoria::registrar('curso_creado', 'curso', $curso->id, "Curso {$curso->codigo} creado.");

        return back()->with('success', 'Curso creado correctamente.');
    }

    public function update(Request $request, Curso $curso): RedirectResponse
    {
        $this->exigirPermiso($request, 'cursos.editar');

        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:160'],
            'descripcion' => ['required', 'string', 'min:10', 'max:5000'],
            'modalidad' => ['required', 'in:presencial,virtual,semipresencial'],
            'duracion_horas' => ['required', 'integer', 'min:1', 'max:2000'],
            'precio' => ['required', 'numeric', 'min:0', 'max:99999999.99'],
            'grupo_whatsapp_url' => ['nullable', 'url', 'max:500'],
            'estado' => ['required', 'in:activo,inactivo'],
        ]);

        $curso->update($datos);

        Auditoria::registrar('curso_editado', 'curso', $curso->id, "Curso {$curso->codigo} actualizado.");

        return back()->with('success', 'Curso actualizado.');
    }

    public function destroy(Request $request, Curso $curso): RedirectResponse
    {
        $this->exigirPermiso($request, 'cursos.eliminar');

        $curso->delete();
        Auditoria::registrar('curso_eliminado', 'curso', $curso->id, "Curso {$curso->codigo} archivado.");

        return redirect()->route('admin.cursos.index')->with('success', 'Curso archivado.');
    }

    public function guardarPublicacion(Request $request, Curso $curso): RedirectResponse
    {
        $user = $this->exigirPermiso($request, 'cursos.publicar');

        $datos = $request->validate([
            'publicado' => ['required', 'boolean'],
            'titulo_publico' => ['required', 'string', 'max:160'],
            'resumen' => ['required', 'string', 'max:400'],
            'descripcion_publica' => ['nullable', 'string', 'max:5000'],
            'modalidad_publica' => ['required', 'in:presencial,virtual,semipresencial'],
            'duracion_texto' => ['nullable', 'string', 'max:80'],
            'inicio_texto' => ['nullable', 'string', 'max:80'],
            'horario_texto' => ['nullable', 'string', 'max:160'],
            'certificacion_texto' => ['nullable', 'string', 'max:200'],
            'temario' => ['nullable', 'string', 'max:5000'],
            'vigente_desde' => ['nullable', 'date'],
            'vigente_hasta' => ['nullable', 'date', 'after_or_equal:vigente_desde'],
            'imagen' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ]);

        $pub = CursoPublicacion::firstOrNew(['curso_id' => $curso->id]);

        if ($request->hasFile('imagen')) {
            if ($pub->imagen_ruta) {
                Storage::disk('public')->delete($pub->imagen_ruta);
            }
            $datos['imagen_ruta'] = $request->file('imagen')->store('cursos', 'public');
        }
        unset($datos['imagen']);

        $pub->fill($datos);
        $pub->publicado_por = $user->id;
        $pub->publicado_at = $datos['publicado'] ? ($pub->publicado_at ?? now()) : null;
        $pub->save();

        Auditoria::registrar($datos['publicado'] ? 'curso_publicado' : 'curso_despublicado', 'curso', $curso->id);

        return back()->with('success', $datos['publicado'] ? 'Ficha publicada en la web.' : 'Ficha guardada como borrador.');
    }
}
