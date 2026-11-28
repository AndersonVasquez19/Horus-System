@extends('pdf.layout')

@section('page_size', 'a4 landscape')

@section('documento_identificador', $titulo)

@section('title')
    {{ $titulo }} &middot; {{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}
@endsection

@section('content')
    @include('pdf.header', [
        'titulo' => $titulo,
        'subtitulo' => $subtitulo,
    ])

    <div class="meta-card">
        <table class="meta-table">
            <tr>
                <td style="width: 34%;">
                    <span class="meta-label">Fecha de emisión</span>
                    <span class="meta-value">{{ $fecha }}</span>
                </td>
                <td style="width: 33%;">
                    <span class="meta-label">Total de registros</span>
                    <span class="meta-value">{{ $total }}</span>
                </td>
                <td style="width: 33%;">
                    <span class="meta-label">Curso filtrado</span>
                    <span class="meta-value">{{ isset($cursoFiltro) ? $cursoFiltro->codigo.' · '.$cursoFiltro->nombre : 'Todos' }}</span>
                </td>
            </tr>
        </table>
        @if (!empty($notaTruncado))
            <div class="meta-notice">{{ $notaTruncado }}</div>
        @endif
    </div>

    @if (!empty($metaResumen))
        <table class="kpi-table">
            <tr>
                @php $anchoKpi = round(100 / max(1, count($metaResumen)), 2); @endphp
                @foreach ($metaResumen as $etiqueta => $valor)
                    <td class="kpi-card" style="width: {{ $anchoKpi }}%;">
                        <span class="kpi-label">{{ $etiqueta }}</span>
                        <span class="kpi-value">{{ $valor }}</span>
                    </td>
                @endforeach
            </tr>
        </table>
    @endif

    <table class="data-table">
        <thead>
            <tr>
                @foreach ($cabeceras as $i => $cabecera)
                    @php $align = $alineaciones[$i] ?? 'left'; @endphp
                    <th class="text-{{ $align }}">{{ $cabecera }}</th>
                @endforeach
            </tr>
        </thead>
        <tbody>
            @forelse ($filas as $fila)
                <tr>
                    @foreach ($fila as $i => $celda)
                        @php $align = $alineaciones[$i] ?? 'left'; @endphp
                        <td class="text-{{ $align }} {{ $align === 'right' ? 'font-semibold' : '' }}">
                            @if (isset($indiceEstado) && $i === $indiceEstado)
                                @include('pdf.badge-estado', ['estado' => $celda])
                            @else
                                {{ $celda ?? '—' }}
                            @endif
                        </td>
                    @endforeach
                </tr>
            @empty
                <tr>
                    <td colspan="{{ count($cabeceras) }}" class="data-table-empty">Sin registros para los filtros aplicados.</td>
                </tr>
            @endforelse
        </tbody>
        @if (!empty($filaTotales) && count($filas) > 0)
            <tfoot>
                <tr>
                    @foreach ($filaTotales as $i => $celdaTotal)
                        @php $align = $alineaciones[$i] ?? 'left'; @endphp
                        <td class="text-{{ $align }}">{{ $celdaTotal }}</td>
                    @endforeach
                </tr>
            </tfoot>
        @endif
    </table>
@endsection
