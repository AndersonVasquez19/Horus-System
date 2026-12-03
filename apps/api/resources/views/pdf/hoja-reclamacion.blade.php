@extends('pdf.layout')

@section('title')
    Hoja de Reclamación {{ $reclamacion->numero }} &middot; {{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}
@endsection

@section('content')
    @php
        $documentoIdentificador = 'Hoja N° '.$reclamacion->numero;
        $codigoLibro = config('reclamaciones.proveedor.codigo_libro') ?: 'LRV-HORUS-2026-001';
        $razonSocial = config('reclamaciones.proveedor.razon_social') ?: \App\Support\ConfiguracionSistema::nombreEmpresa();
        $ruc = config('reclamaciones.proveedor.ruc') ?: '—';
        $direccionEst = config('reclamaciones.proveedor.direccion') ?: 'Sede Virtual';
    @endphp

    @include('pdf.header', [
        'titulo' => 'Libro de Reclamaciones Virtual — Hoja de Reclamación',
        'subtitulo' => 'Código del Libro: '.$codigoLibro.' · Hoja N° '.$reclamacion->numero,
    ])

    <div class="meta-card">
        <table class="meta-table">
            <tr>
                <td style="width: 34%;">
                    <span class="meta-label">Razón social</span>
                    <span class="meta-value">{{ $razonSocial }}</span>
                </td>
                <td style="width: 33%;">
                    <span class="meta-label">RUC</span>
                    <span class="meta-value">{{ $ruc }}</span>
                </td>
                <td style="width: 33%;">
                    <span class="meta-label">Código del libro</span>
                    <span class="meta-value" style="font-family: monospace;">{{ $codigoLibro }}</span>
                </td>
            </tr>
            <tr>
                <td colspan="2">
                    <span class="meta-label">Establecimiento</span>
                    <span class="meta-value">{{ $direccionEst }}</span>
                </td>
                <td>
                    <span class="meta-label">Fecha de registro</span>
                    <span class="meta-value">{{ $recibidaLocal }}</span>
                </td>
            </tr>
            <tr>
                <td>
                    <span class="meta-label">Tipo</span>
                    <span class="meta-value">{{ $reclamacion->tipo === 'reclamo' ? 'Reclamo' : 'Queja' }}</span>
                </td>
                <td>
                    <span class="meta-label">Estado</span>
                    <span class="meta-value">@include('pdf.badge-estado', ['estado' => $reclamacion->estado])</span>
                </td>
                <td>
                    <span class="meta-label">Fecha límite de respuesta</span>
                    <span class="meta-value">{{ $reclamacion->fecha_limite->format('d/m/Y') }}</span>
                </td>
            </tr>
        </table>
    </div>

    <div class="section-title">1. Identificación del consumidor reclamante</div>
    <div class="meta-card">
        <table class="meta-table">
            <tr>
                <td style="width: 50%;">
                    <span class="meta-label">Nombres y apellidos</span>
                    <span class="meta-value">{{ $reclamacion->nombres }} {{ $reclamacion->apellidos }}</span>
                </td>
                <td style="width: 50%;">
                    <span class="meta-label">Documento de identidad</span>
                    <span class="meta-value">{{ strtoupper($reclamacion->tipo_documento) }} {{ $reclamacion->numero_documento }}</span>
                </td>
            </tr>
            <tr>
                <td>
                    <span class="meta-label">Correo electrónico</span>
                    <span class="meta-value">{{ $reclamacion->email }}</span>
                </td>
                <td>
                    <span class="meta-label">Teléfono</span>
                    <span class="meta-value">{{ $reclamacion->telefono }}</span>
                </td>
            </tr>
            <tr>
                <td colspan="2">
                    <span class="meta-label">Domicilio</span>
                    <span class="meta-value">{{ $reclamacion->domicilio }}</span>
                </td>
            </tr>
            @if ($reclamacion->es_menor)
                <tr>
                    <td>
                        <span class="meta-label">Representante (menor de edad)</span>
                        <span class="meta-value">{{ $reclamacion->representante_nombre }}</span>
                    </td>
                    <td>
                        <span class="meta-label">Contacto representante</span>
                        <span class="meta-value">{{ $reclamacion->representante_telefono }} · {{ $reclamacion->representante_email }}</span>
                    </td>
                </tr>
            @endif
        </table>
    </div>

    @if ($reclamacion->tipo === 'reclamo')
        <div class="section-title">2. Identificación del bien contratado</div>
        <div class="meta-card">
            <table class="meta-table">
                <tr>
                    <td style="width: 50%;">
                        <span class="meta-label">Tipo</span>
                        <span class="meta-value">{{ ucfirst((string) ($reclamacion->bien_tipo ?? 'Servicio')) }}</span>
                    </td>
                    <td style="width: 50%;">
                        <span class="meta-label">Monto reclamado</span>
                        <span class="meta-value">{{ $reclamacion->monto_bien !== null ? 'S/ '.$reclamacion->monto_bien : 'No aplica' }}</span>
                    </td>
                </tr>
                <tr>
                    <td colspan="2">
                        <span class="meta-label">Descripción</span>
                        <span class="meta-value">{{ $reclamacion->bien_descripcion ?? '—' }}</span>
                    </td>
                </tr>
            </table>
        </div>
    @endif

    <div class="section-title">3. Detalle y pedido del consumidor</div>
    <div class="meta-card">
        <table class="meta-table">
            <tr>
                <td>
                    <span class="meta-label">Detalle</span>
                    <div class="meta-value" style="white-space: pre-wrap;">{{ $reclamacion->detalle }}</div>
                </td>
            </tr>
            <tr>
                <td>
                    <span class="meta-label">Pedido del consumidor</span>
                    <div class="meta-value" style="white-space: pre-wrap;">{{ $reclamacion->pedido }}</div>
                </td>
            </tr>
            <tr>
                <td>
                    <span class="meta-label">Canal de respuesta solicitado</span>
                    <span class="meta-value">{{ $reclamacion->canal_respuesta === 'carta' ? 'Carta al domicilio' : 'Correo electrónico' }}</span>
                </td>
            </tr>
        </table>
    </div>

    @if ($reclamacion->respuesta !== null && $reclamacion->respuesta !== '')
        <div class="section-title">4. Respuesta del proveedor</div>
        <div class="meta-card">
            <table class="meta-table">
                <tr>
                    <td>
                        <span class="meta-label">Fecha de respuesta</span>
                        <span class="meta-value">{{ $respondidaLocal ?? '—' }}</span>
                    </td>
                </tr>
                <tr>
                    <td>
                        <span class="meta-label">Respuesta formal</span>
                        <div class="meta-value" style="white-space: pre-wrap;">{{ $reclamacion->respuesta }}</div>
                    </td>
                </tr>
            </table>
        </div>
    @endif

    @include('pdf.footer', ['fecha' => $impresaLocal, 'nota' => 'Constancia oficial del Libro de Reclamaciones Virtual · '.$codigoLibro])
@endsection
