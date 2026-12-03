@extends('pdf.layout')

@section('page_size', 'a4 portrait')

@section('documento_identificador', 'Lista de Aula · '.$convocatoria->codigo)

@section('title')
    Lista de Aula {{ $convocatoria->codigo }} &middot; {{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}
@endsection

@section('content')
    @php
        $logoFile = public_path('assets/images/index/logos/logo-horus.png');
        $logoData = file_exists($logoFile) ? 'data:image/png;base64,' . base64_encode((string) file_get_contents($logoFile)) : null;
    @endphp
    <div class="bt-scope">
        <table class="bt-masthead-table">
            <tr>
                <td style="width: 64%;">
                    <table class="bt-brand-table">
                        <tr>
                            @if ($logoData)
                                <td><img src="{{ $logoData }}" class="bt-logo" alt="{{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}"></td>
                            @endif
                            <td>
                                <h1 class="bt-title">Lista de Estudiantes</h1>
                                <p class="bt-subtitle">
                                    {{ $convocatoria->curso?->nombre ?? 'Curso' }}
                                    &middot; Convocatoria {{ $convocatoria->codigo }}
                                </p>
                            </td>
                        </tr>
                    </table>
                </td>
                <td style="width: 36%;">
                    <table class="bt-meta-table">
                        <tr>
                            <td>Emisión</td>
                            <td class="bt-meta-val">{{ $fecha }} (Lima)</td>
                        </tr>
                        <tr>
                            <td>Inscritos</td>
                            <td class="bt-meta-val">{{ count($alumnos) }}</td>
                        </tr>
                        <tr>
                            <td>Modalidad</td>
                            <td class="bt-meta-val">{{ ucfirst((string) $convocatoria->modalidad) }}</td>
                        </tr>
                    </table>
                </td>
            </tr>
        </table>

        <table class="bt-table">
            <thead>
                <tr>
                    <th class="text-center" style="width: 7%;">
                        <span class="bt-th-main">N.º</span>
                    </th>
                    <th class="text-left" style="width: 47%;">
                        <span class="bt-th-main">Estudiante</span>
                        <span class="bt-th-sub">Apellidos y nombres &middot; DNI</span>
                    </th>
                    <th class="text-center" style="width: 20%;">
                        <span class="bt-th-main">Teléfono</span>
                        <span class="bt-th-sub">Contacto</span>
                    </th>
                    <th class="text-center" style="width: 26%;">
                        <span class="bt-th-main">Firma / Conformidad</span>
                        <span class="bt-th-sub">Control de ingreso</span>
                    </th>
                </tr>
            </thead>
            <tbody>
                @forelse ($alumnos as $i => $a)
                    <tr>
                        <td class="text-center">{{ $i + 1 }}</td>
                        <td class="text-left">
                            <span class="bt-prim">{{ $a['nombre'] }}</span>
                            <span class="bt-sec">DNI {{ $a['dni'] }}</span>
                        </td>
                        <td class="text-center">{{ $a['telefono'] ?? '—' }}</td>
                        <td></td>
                    </tr>
                @empty
                    <tr>
                        <td colspan="4" class="data-table-empty">No hay estudiantes matriculados vigentes en esta convocatoria.</td>
                    </tr>
                @endforelse
            </tbody>
        </table>
    </div>
@endsection
