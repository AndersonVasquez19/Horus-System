@extends('pdf.layout')

@section('page_size', $orientacion ?? 'a4 landscape')

@section('documento_identificador', $titulo)

@section('title')
    {{ $titulo }} &middot; {{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}
@endsection

@section('content')
    @php
        $logoFile = public_path('assets/images/index/logos/logo-horus.png');
        $logoData = file_exists($logoFile) ? 'data:image/png;base64,' . base64_encode((string) file_get_contents($logoFile)) : null;
    @endphp
    <div class="bt-scope">
        <table class="bt-masthead-table">
            <tr>
                <td style="width: 62%;">
                    <table class="bt-brand-table">
                        <tr>
                            @if ($logoData)
                                <td><img src="{{ $logoData }}" class="bt-logo" alt="{{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}"></td>
                            @endif
                            <td>
                                <h1 class="bt-title">{{ $titulo }}</h1>
                                <p class="bt-subtitle">{{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}@if (!empty($subtitulo)) &middot; {{ $subtitulo }}@endif</p>
                            </td>
                        </tr>
                    </table>
                </td>
                <td style="width: 38%;">
                    <table class="bt-meta-table">
                        <tr>
                            <td>Emisión</td>
                            <td class="bt-meta-val">{{ $fecha }} (Lima)</td>
                        </tr>
                        <tr>
                            <td>Registros</td>
                            <td class="bt-meta-val">{{ $total }}</td>
                        </tr>
                        @foreach (($metadatos ?? []) as $etiquetaMeta => $valorMeta)
                            <tr>
                                <td>{{ $etiquetaMeta }}</td>
                                <td class="bt-meta-val">{{ $valorMeta }}</td>
                            </tr>
                        @endforeach
                    </table>
                </td>
            </tr>
        </table>

        @if (!empty($kpis))
            <table class="bt-kpi-table">
                <tr>
                    @php $anchoKpi = round(100 / max(1, count($kpis)), 2); @endphp
                    @foreach ($kpis as $etiqueta => $valor)
                        <td style="width: {{ $anchoKpi }}%;">
                            <span class="bt-kpi-lbl">{{ $etiqueta }}</span>
                            <span class="bt-kpi-val">{{ $valor }}</span>
                        </td>
                    @endforeach
                </tr>
            </table>
        @endif

        @if (!empty($notaTruncado))
            <p class="bt-notice">{{ $notaTruncado }}</p>
        @endif

        <table class="bt-table">
            <thead>
                <tr>
                    @foreach ($cabeceras as $i => $cabecera)
                        @php $align = $alineaciones[$i] ?? 'left'; @endphp
                        <th class="text-{{ $align }}">
                            <span class="bt-th-main">{{ $cabecera }}</span>
                        </th>
                    @endforeach
                </tr>
            </thead>
            <tbody>
                @forelse ($filas as $fila)
                    <tr>
                        @foreach ($fila as $i => $celda)
                            @php
                                $align = $alineaciones[$i] ?? 'left';
                                $extraClass = $align === 'right' ? 'font-semibold' : '';
                                if (isset($indiceEstado) && $i === $indiceEstado) {
                                    $st = strtolower(trim((string) ($celda ?? '')));
                                    $extraClass = match ($st) {
                                        'pagada', 'pagado', 'activo', 'activa', 'emitido', 'emitida', 'abierta', 'resuelta', 'respondida', 'completada', 'aprobada', 'sí', 'si' => 'bt-st-ok',
                                        'pendiente', 'parcial', 'en curso', 'en_curso', 'en revisión', 'en_revision', 'en proceso', 'en_proceso', 'borrador' => 'bt-st-warn',
                                        'anulada', 'anulado', 'vencida', 'vencido', 'inactivo', 'inactiva', 'cancelada', 'cancelado', 'rechazada', 'cerrada' => 'bt-st-err',
                                        default => 'bt-st-muted',
                                    };
                                }
                            @endphp
                            <td class="text-{{ $align }} {{ $extraClass }}">
                                {{ $celda !== null && $celda !== '' ? $celda : '—' }}
                            </td>
                        @endforeach
                    </tr>
                @empty
                    <tr>
                        <td colspan="{{ count($cabeceras) }}" class="data-table-empty">{{ $textoVacio ?? 'No hay registros para los filtros aplicados.' }}</td>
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
    </div>
@endsection
