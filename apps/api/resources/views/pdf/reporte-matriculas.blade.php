@extends('pdf.layout')

@section('page_size', 'a4 landscape')

@section('documento_identificador', 'Reporte de Matrículas')

@section('title')
    Reporte de Matrículas &middot; {{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}
@endsection

@section('content')
    @include('pdf.header', [
        'titulo' => 'Reporte de Matrículas',
        'subtitulo' => 'Consolidado institucional y control académico de registros',
    ])

    {{-- Bloque de información y metadatos del documento --}}
    <div class="meta-card">
        <table class="meta-table">
            <tr>
                <td style="width: 24%;">
                    <span class="meta-label">Fecha de emisión</span>
                    <span class="meta-value">{{ $fecha }}</span>
                </td>
                <td style="width: 24%;">
                    <span class="meta-label">Coincidencias</span>
                    <span class="meta-value">Total de coincidencias: {{ $matriculas->total() }}</span>
                </td>
                <td style="width: 30%;">
                    <span class="meta-label">Alcance del lote</span>
                    <span class="meta-value">Registros incluidos: {{ $matriculas->count() }} &middot; Rango {{ $matriculas->firstItem() ?? 0 }}–{{ $matriculas->lastItem() ?? 0 }}</span>
                </td>
                <td style="width: 22%;">
                    <span class="meta-label">Lote consultado</span>
                    <span class="meta-value">Lote {{ $matriculas->currentPage() }} de {{ $matriculas->lastPage() }}</span>
                </td>
            </tr>
            <tr>
                <td>
                    <span class="meta-label">Búsqueda</span>
                    <span class="meta-value">{{ $filtros['busqueda'] ?? 'Sin filtro' }}</span>
                </td>
                <td>
                    <span class="meta-label">Estado</span>
                    <span class="meta-value">{{ isset($filtros['estado']) ? ucfirst($filtros['estado']) : 'Todos' }}</span>
                </td>
                <td>
                    <span class="meta-label">Curso</span>
                    <span class="meta-value">{{ isset($cursoFiltro) ? $cursoFiltro->codigo.' · '.$cursoFiltro->nombre : 'Todos' }}</span>
                </td>
                <td>
                    <span class="meta-label">Capacidad por lote</span>
                    <span class="meta-value">Hasta {{ $limitePdf }} registros</span>
                </td>
            </tr>
            @if (!empty($filtros['eliminados']))
            <tr>
                <td colspan="4" style="padding-top: 4px;">
                    <span class="meta-label">Condición especial</span>
                    <span class="meta-value" style="color: #B91C1C;">Solo matrículas eliminadas</span>
                </td>
            </tr>
            @endif
        </table>
        @if ($matriculas->lastPage() > 1)
            <div class="meta-notice">
                Este PDF incluye un solo lote. Usa «PDF completo» o «Excel» desde el panel de reportes para descargar todas las coincidencias.
            </div>
        @endif
    </div>

    {{-- Tabla de registros estructurada y estilizada --}}
    <table class="data-table">
        <thead>
            <tr>
                <th class="text-center" style="width: 10%;">DNI</th>
                <th class="text-left" style="width: 24%;">Estudiante</th>
                <th class="text-left" style="width: 25%;">Curso</th>
                <th class="text-center" style="width: 11%;">Edición</th>
                <th class="text-center" style="width: 10%;">Fecha</th>
                <th class="text-center" style="width: 10%;">Estado</th>
                <th class="text-right" style="width: 10%;">Monto pagado</th>
            </tr>
        </thead>
        <tbody>
            @forelse ($matriculas as $matricula)
                <tr>
                    <td class="text-center font-semibold">{{ $matricula->estudiante?->dni ?? '—' }}</td>
                    <td class="text-left">
                        <span class="font-bold text-dark">{{ $matricula->estudiante?->nombres }} {{ $matricula->estudiante?->apellidos }}</span>
                    </td>
                    <td class="text-left">{{ $matricula->curso?->nombre ?? '—' }}</td>
                    <td class="text-center text-muted">{{ $matricula->convocatoria?->codigo ?? '—' }}</td>
                    <td class="text-center">{{ $matricula->fecha_matricula?->format('d/m/Y') }}</td>
                    <td class="text-center">
                        @include('pdf.badge-estado', ['estado' => $matricula->estado])
                    </td>
                    <td class="text-right font-semibold">
                        {{ $matricula->monto_pagado !== null ? \App\Support\ConfiguracionSistema::monto($matricula->monto_pagado) : '—' }}
                    </td>
                </tr>
            @empty
                <tr>
                    <td colspan="7" class="data-table-empty">No hay matrículas que coincidan con los filtros.</td>
                </tr>
            @endforelse
        </tbody>
        @if ($matriculas->count() > 0)
            <tfoot>
                <tr>
                    <td colspan="6" class="text-right">SUBTOTAL DEL LOTE ({{ $matriculas->count() }} registros)</td>
                    <td class="text-right">{{ \App\Support\ConfiguracionSistema::monto($subtotalLote ?? 0) }}</td>
                </tr>
            </tfoot>
        @endif
    </table>
@endsection
