@extends('pdf.layout')

@section('page_size', 'a4 landscape')

@section('documento_identificador', 'Reporte de Matrículas')

@section('title')
    Reporte de Matrículas &middot; {{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}
@endsection

@section('content')
    @php
        $logoFile = public_path('assets/images/index/logos/logo-horus.png');
        $logoData = file_exists($logoFile) ? 'data:image/png;base64,' . base64_encode((string) file_get_contents($logoFile)) : null;
    @endphp
    <div class="bt-scope">
    <table class="bt-masthead-table">
        <tr>
            <td style="width: 58%;">
                <table class="bt-brand-table">
                    <tr>
                        @if ($logoData)
                            <td><img src="{{ $logoData }}" class="bt-logo" alt="{{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}"></td>
                        @endif
                        <td>
                            <h1 class="bt-title">Reporte de Matrículas</h1>
                            <p class="bt-subtitle">
                                {{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}
                                &middot; Estado: {{ isset($filtros['estado']) ? ucfirst($filtros['estado']) : 'Todos' }}
                                &middot; Curso: {{ isset($cursoFiltro) ? $cursoFiltro->codigo.' · '.$cursoFiltro->nombre : 'Todos' }}
                                @if (!empty($filtros['busqueda']))
                                    &middot; Búsqueda: {{ $filtros['busqueda'] }}
                                @endif
                                @if (!empty($filtros['eliminados']))
                                    &middot; Solo matrículas eliminadas
                                @endif
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
            <td style="width: 42%;">
                <table class="bt-meta-table">
                    <tr>
                        <td>Emisión</td>
                        <td class="bt-meta-val">{{ $fecha }} (Lima)</td>
                    </tr>
                    <tr>
                        <td>Alcance</td>
                        <td class="bt-meta-val">Total de coincidencias: {{ $matriculas->total() }}</td>
                    </tr>
                    <tr>
                        <td>Lote</td>
                        <td class="bt-meta-val">Lote {{ $matriculas->currentPage() }} de {{ $matriculas->lastPage() }} &middot; Registros incluidos: {{ $matriculas->count() }} &middot; Rango {{ $matriculas->firstItem() ?? 0 }}–{{ $matriculas->lastItem() ?? 0 }}</td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>

    @if ($matriculas->lastPage() > 1)
        <p class="bt-notice">
            Este PDF incluye un solo lote (máximo {{ $limitePdf }} registros). Usa «PDF completo» o «Excel» desde el panel de reportes para descargar todas las coincidencias.
        </p>
    @endif

    <table class="bt-table">
        <thead>
            <tr>
                <th class="text-left" style="width: 31%;">
                    <span class="bt-th-main">Estudiante</span>
                    <span class="bt-th-sub">Apellidos y nombres &middot; DNI</span>
                </th>
                <th class="text-left" style="width: 32%;">
                    <span class="bt-th-main">Programa académico</span>
                    <span class="bt-th-sub">Curso &middot; Edición</span>
                </th>
                <th class="text-center" style="width: 12%;">
                    <span class="bt-th-main">Fecha</span>
                    <span class="bt-th-sub">Inscripción</span>
                </th>
                <th class="text-center" style="width: 11%;">
                    <span class="bt-th-main">Estado</span>
                    <span class="bt-th-sub">Situación</span>
                </th>
                <th class="text-right" style="width: 14%;">
                    <span class="bt-th-main">Monto pagado</span>
                    <span class="bt-th-sub">PEN (S/)</span>
                </th>
            </tr>
        </thead>
        <tbody>
            @forelse ($matriculas as $matricula)
                @php
                    $st = strtolower(trim((string) $matricula->estado));
                    $stClass = match ($st) {
                        'pagada' => 'bt-st-ok',
                        'pendiente', 'parcial' => 'bt-st-warn',
                        'anulada', 'vencida' => 'bt-st-err',
                        default => 'bt-st-muted',
                    };
                    $metaCurso = collect([$matricula->curso?->codigo, $matricula->convocatoria?->codigo])->filter()->implode(' · ');
                @endphp
                <tr>
                    <td class="text-left">
                        <span class="bt-prim">{{ trim(($matricula->estudiante?->nombres ?? '').' '.($matricula->estudiante?->apellidos ?? '')) ?: '—' }}</span>
                        <span class="bt-sec">DNI {{ $matricula->estudiante?->dni ?? '—' }}</span>
                    </td>
                    <td class="text-left">
                        <span class="bt-prim">{{ $matricula->curso?->nombre ?? '—' }}</span>
                        <span class="bt-sec">{{ $metaCurso !== '' ? $metaCurso : 'Sin convocatoria asignada' }}</span>
                    </td>
                    <td class="text-center">{{ $matricula->fecha_matricula?->format('d/m/Y') ?? '—' }}</td>
                    <td class="text-center {{ $stClass }}">{{ ucfirst((string) $matricula->estado) }}</td>
                    <td class="text-right font-semibold">
                        {{ ($mostrarMontos ?? false) && $matricula->monto_pagado !== null ? \App\Support\ConfiguracionSistema::monto($matricula->monto_pagado) : '—' }}
                    </td>
                </tr>
            @empty
                <tr>
                    <td colspan="5" class="data-table-empty">No hay matrículas que coincidan con los filtros.</td>
                </tr>
            @endforelse
        </tbody>
        @if ($matriculas->count() > 0)
            <tfoot>
                <tr>
                    <td colspan="4" class="text-right">SUBTOTAL DEL LOTE ({{ $matriculas->count() }} registros)</td>
                    <td class="text-right">{{ ($mostrarMontos ?? false) ? \App\Support\ConfiguracionSistema::monto($subtotalLote ?? 0) : '—' }}</td>
                </tr>
            </tfoot>
        @endif
    </table>
    </div>
@endsection
