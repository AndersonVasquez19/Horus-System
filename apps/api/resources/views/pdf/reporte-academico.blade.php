@extends('pdf.layout')

@section('page_size', 'a4 landscape')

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
                            <p class="bt-subtitle">{{ \App\Support\ConfiguracionSistema::nombreEmpresa() }} &middot; {{ $subtitulo }}</p>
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
                    <tr>
                        <td>Curso</td>
                        <td class="bt-meta-val">{{ isset($cursoFiltro) ? $cursoFiltro->codigo.' · '.$cursoFiltro->nombre : 'Todos' }}</td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>

    @if (!empty($metaResumen))
        <table class="bt-kpi-table">
            <tr>
                @php $anchoKpi = round(100 / max(1, count($metaResumen)), 2); @endphp
                @foreach ($metaResumen as $etiqueta => $valor)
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

    @if (($modoBooktabs ?? 'matriculas') === 'pagos')
        <table class="bt-table">
            <thead>
                <tr>
                    <th class="text-left" style="width: 27%;">
                        <span class="bt-th-main">Estudiante</span>
                        <span class="bt-th-sub">Apellidos y nombres &middot; DNI</span>
                    </th>
                    <th class="text-left" style="width: 29%;">
                        <span class="bt-th-main">Programa académico</span>
                        <span class="bt-th-sub">Curso &middot; Edición &middot; Matrícula</span>
                    </th>
                    <th class="text-right" style="width: 14%;">
                        <span class="bt-th-main">Total pactado</span>
                        <span class="bt-th-sub">PEN (S/)</span>
                    </th>
                    <th class="text-right" style="width: 16%;">
                        <span class="bt-th-main">Cobrado y avance</span>
                        <span class="bt-th-sub">Confirmado en libro</span>
                    </th>
                    <th class="text-right" style="width: 14%;">
                        <span class="bt-th-main">Saldo pendiente</span>
                        <span class="bt-th-sub">Estado</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                @forelse ($filasBooktabs as $fila)
                    @php
                        $st = strtolower(trim((string) $fila['estado']));
                        $stClass = match ($st) {
                            'pagada' => 'bt-st-ok',
                            'pendiente', 'parcial' => 'bt-st-warn',
                            'vencida', 'anulada' => 'bt-st-err',
                            default => 'bt-st-muted',
                        };
                        $barClass = match ($st) {
                            'pagada' => '',
                            'parcial' => 'bt-bar-fill-warn',
                            default => 'bt-bar-fill-err',
                        };
                        $metaProg = collect([
                            $fila['curso_codigo'] ?? null,
                            $fila['edicion'] ?? null,
                            isset($fila['matricula_id']) ? 'Mat. '.$fila['matricula_id'] : null,
                        ])->filter()->implode(' · ');
                    @endphp
                    <tr>
                        <td class="text-left">
                            <span class="bt-prim">{{ $fila['estudiante'] }}</span>
                            <span class="bt-sec">DNI {{ $fila['dni'] }}</span>
                        </td>
                        <td class="text-left">
                            <span class="bt-prim">{{ $fila['curso'] }}</span>
                            <span class="bt-sec">{{ $metaProg }}</span>
                        </td>
                        <td class="text-right">{{ $fila['total'] }}</td>
                        <td class="text-right">
                            <span class="bt-prim">{{ $fila['pagado'] }}</span>
                            <div class="bt-bar-track">
                                <div class="bt-bar-fill {{ $barClass }}" style="width: {{ (int) $fila['porcentaje'] }}%;"></div>
                            </div>
                        </td>
                        <td class="text-right">
                            <span class="bt-prim {{ $st === 'pagada' ? '' : $stClass }}">{{ $fila['saldo'] }}</span>
                            <span class="bt-sec {{ $stClass }}">{{ $fila['estado'] }} &middot; {{ (int) $fila['porcentaje'] }}%</span>
                        </td>
                    </tr>
                @empty
                    <tr>
                        <td colspan="5" class="data-table-empty">Sin registros para los filtros aplicados.</td>
                    </tr>
                @endforelse
            </tbody>
            @if (count($filasBooktabs) > 0)
                <tfoot>
                    <tr>
                        <td colspan="2">{{ $totalesBooktabs['etiqueta'] ?? 'TOTAL GENERAL' }}</td>
                        <td class="text-right">{{ $totalesBooktabs['total'] ?? '' }}</td>
                        <td class="text-right">{{ $totalesBooktabs['pagado'] ?? '' }}</td>
                        <td class="text-right">{{ $totalesBooktabs['saldo'] ?? '' }}</td>
                    </tr>
                </tfoot>
            @endif
        </table>
    @else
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
                @forelse ($filasBooktabs as $fila)
                    @php
                        $st = strtolower(trim((string) $fila['estado']));
                        $stClass = match ($st) {
                            'pagada' => 'bt-st-ok',
                            'pendiente', 'parcial' => 'bt-st-warn',
                            'anulada', 'vencida' => 'bt-st-err',
                            default => 'bt-st-muted',
                        };
                        $metaCurso = collect([$fila['curso_codigo'] ?? null, $fila['edicion'] ?? null])->filter()->implode(' · ');
                    @endphp
                    <tr>
                        <td class="text-left">
                            <span class="bt-prim">{{ $fila['estudiante'] }}</span>
                            <span class="bt-sec">DNI {{ $fila['dni'] }}</span>
                        </td>
                        <td class="text-left">
                            <span class="bt-prim">{{ $fila['curso'] }}</span>
                            <span class="bt-sec">{{ $metaCurso !== '' ? $metaCurso : 'Sin convocatoria asignada' }}</span>
                        </td>
                        <td class="text-center">{{ $fila['fecha'] }}</td>
                        <td class="text-center {{ $stClass }}">{{ $fila['estado'] }}</td>
                        <td class="text-right font-semibold">{{ $fila['monto'] }}</td>
                    </tr>
                @empty
                    <tr>
                        <td colspan="5" class="data-table-empty">Sin registros para los filtros aplicados.</td>
                    </tr>
                @endforelse
            </tbody>
            @if (count($filasBooktabs) > 0)
                <tfoot>
                    <tr>
                        <td colspan="4" class="text-right">{{ $totalesBooktabs['etiqueta'] ?? 'TOTAL GENERAL' }}</td>
                        <td class="text-right">{{ $totalesBooktabs['monto'] ?? '' }}</td>
                    </tr>
                </tfoot>
            @endif
        </table>
    @endif
    </div>
@endsection
