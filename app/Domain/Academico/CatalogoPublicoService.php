<?php

declare(strict_types=1);

namespace App\Domain\Academico;

use App\Models\CursoPublicacion;
use Illuminate\Support\Collection;

final class CatalogoPublicoService
{
    /**
     * @return Collection<int, array{
     *     id: int,
     *     slug: string,
     *     titulo: string,
     *     resumen: string,
     *     descripcion: string|null,
     *     modalidad: string,
     *     duracion: string|null,
     *     inicio: string|null,
     *     horario: string|null,
     *     certificacion: string|null,
     *     temario: string|null,
     *     imagen_url: string|null,
     *     vigente_hasta: string|null
     * }>
     */
    public function cursosVigentes(): Collection
    {
        $hoy = now('America/Lima')->toDateString();

        return CursoPublicacion::query()
            ->with(['curso:id,codigo,slug,estado'])
            ->where('publicado', true)
            ->whereHas('curso', fn ($q) => $q->where('estado', 'activo')->whereNull('deleted_at'))
            ->where(function ($q) use ($hoy): void {
                $q->whereNull('vigente_desde')->orWhere('vigente_desde', '<=', $hoy);
            })
            ->where(function ($q) use ($hoy): void {
                $q->whereNull('vigente_hasta')->orWhere('vigente_hasta', '>=', $hoy);
            })
            ->orderByDesc('publicado_at')
            ->get()
            ->map(fn (CursoPublicacion $p): array => [
                'id' => $p->curso_id,
                'slug' => $p->curso->slug,
                'titulo' => $p->titulo_publico,
                'resumen' => $p->resumen,
                'descripcion' => $p->descripcion_publica,
                'modalidad' => $p->modalidad_publica,
                'duracion' => $p->duracion_texto,
                'inicio' => $p->inicio_texto,
                'horario' => $p->horario_texto,
                'certificacion' => $p->certificacion_texto,
                'temario' => $p->temario,
                'imagen_url' => $p->imagen_ruta ? '/storage/'.$p->imagen_ruta : null,
                'vigente_hasta' => $p->vigente_hasta?->toDateString(),
            ]);
    }
}
