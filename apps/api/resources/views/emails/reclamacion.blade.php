{{--
    Libro de Reclamaciones (ReclamacionMail). La parte de texto plano es la constancia exacta; esta vista presenta el
    MISMO texto: `$hoja` es la hoja leída de vuelta (HojaReclamacion::leer) y, si no es una hoja (respuesta o
    propuesta), el texto va por párrafos. Variables: $asunto, $texto, $tipo, $hoja, $puedeResponder.
--}}
@extends('emails.layouts.base')

@php
    $presentacion = match ($tipo) {
        'copia_hoja' => ['Libro de Reclamaciones', 'Recibimos su hoja de reclamación', 'Esta es la copia de la hoja que registró en nuestro Libro de Reclamaciones virtual.'],
        'aviso_empresa' => ['Aviso interno', 'Nueva hoja en el Libro de Reclamaciones', null],
        'respuesta' => ['Libro de Reclamaciones', $asunto, 'Le hacemos llegar la respuesta de Horus Group a su hoja de reclamación.'],
        'propuesta' => ['Libro de Reclamaciones · Propuesta de solución', $asunto, 'Le hacemos llegar una propuesta de solución para su hoja de reclamación.'],
        default => ['Libro de Reclamaciones', $asunto, null],
    };
    [$antetitulo, $titulo, $entrada] = $presentacion;

    // Número, registro y plazo van al resumen; el resto de campos, a su sección.
    $resumen = [];
    $secciones = [];
    if ($hoja !== null) {
        foreach ($hoja['secciones'] as $i => $seccion) {
            $campos = [];
            foreach ($seccion['campos'] as $campo) {
                if (in_array($campo['etiqueta'], ['Número', 'Fecha de registro', 'Fecha límite de respuesta'], true)) {
                    $resumen[$campo['etiqueta']] = $campo['valor'];
                } else {
                    $campos[] = $campo;
                }
            }
            if ($campos !== []) {
                $nombre = $seccion['titulo'] ?? ($i === 0 ? 'Datos del proveedor' : null);
                $secciones[] = ['titulo' => $nombre !== null ? preg_replace('/^\d+\.\s*/u', '', $nombre) : null, 'numero' => $seccion['titulo'] !== null ? (int) $seccion['titulo'] : null, 'campos' => $campos];
            }
        }
    }
    $parrafos = $hoja === null ? preg_split('/\n\s*\n/u', trim($texto)) : [];
    $limite = $resumen['Fecha límite de respuesta'] ?? null;
@endphp

@section('asunto', $asunto)
@section('preheader', match (true) {
    $tipo === 'copia_hoja' && isset($resumen['Número']) => 'Copia de su hoja de reclamación N° '.$resumen['Número'].($limite !== null ? '. Respuesta a más tardar el '.$limite.'.' : '.'),
    $tipo === 'aviso_empresa' && isset($resumen['Número']) => 'Hoja N° '.$resumen['Número'].' recibida por la web. Respóndela desde el panel.',
    default => $asunto,
})

@section('contenido')
    <div style="margin:0 0 8px;font-size:11px;font-weight:bold;letter-spacing:0.12em;text-transform:uppercase;color:#C9A24B;">{{ $antetitulo }}</div>
    <h1 style="margin:0 0 16px;font-size:23px;line-height:1.3;color:#273C5A;">{{ $titulo }}</h1>

    @if ($hoja !== null && $hoja['intro'] !== [])
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
            <tr>
                <td bgcolor="#fdf8ec" style="background-color:#fdf8ec;border:1px solid #ecdcb0;border-left:4px solid #C9A24B;border-radius:6px;padding:14px 18px;font-size:14px;line-height:1.6;color:#5b4a1e;">
                    @foreach ($hoja['intro'] as $linea)
                        <div>{{ $linea }}</div>
                    @endforeach
                </td>
            </tr>
        </table>
    @endif

    @if ($entrada !== null)
        <p style="margin:0 0 20px;">{{ $entrada }}@if ($tipo === 'copia_hoja' && $limite !== null) Le daremos respuesta a más tardar el <strong>{{ $limite }}</strong>.@endif</p>
    @endif

    @if ($hoja !== null)
        {{-- Resumen: número, fecha de registro y plazo de respuesta. --}}
        @if ($resumen !== [])
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px;">
                <tr>
                    <td bgcolor="#f8fafc" style="background-color:#f8fafc;border:1px solid #dce4ee;border-top:3px solid #273C5A;border-radius:8px;padding:18px 20px;">
                        @isset($resumen['Número'])
                            <div style="font-size:11px;line-height:1.4;letter-spacing:0.1em;text-transform:uppercase;color:#526575;">Hoja de reclamación N°</div>
                            <div style="margin:4px 0 14px;font-family:'Courier New',Courier,monospace;font-size:22px;line-height:1.3;font-weight:bold;letter-spacing:0.05em;color:#273C5A;">{{ $resumen['Número'] }}</div>
                        @endisset
                        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                            <tr>
                                @isset($resumen['Fecha de registro'])
                                    <td valign="top" width="50%" style="padding-right:10px;">
                                        <div style="font-size:11px;line-height:1.4;letter-spacing:0.08em;text-transform:uppercase;color:#526575;">Registrada el</div>
                                        <div style="margin-top:2px;font-size:15px;font-weight:bold;color:#1e293b;">{{ $resumen['Fecha de registro'] }}</div>
                                    </td>
                                @endisset
                                @if ($limite !== null)
                                    <td valign="top" width="50%">
                                        <div style="font-size:11px;line-height:1.4;letter-spacing:0.08em;text-transform:uppercase;color:#526575;">Fecha límite de respuesta</div>
                                        <div style="margin-top:2px;font-size:15px;font-weight:bold;color:#9a6b00;">{{ $limite }}</div>
                                    </td>
                                @endif
                            </tr>
                        </table>
                    </td>
                </tr>
            </table>
        @endif

        {{-- Secciones del formulario oficial (Anexo I). --}}
        @foreach ($secciones as $seccion)
            @if ($seccion['titulo'] !== null)
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;">
                    <tr>
                        @if ($seccion['numero'] !== null)
                            <td valign="middle" width="26" style="width:26px;">
                                <div style="width:22px;height:22px;line-height:22px;border-radius:11px;background-color:#273C5A;color:#ffffff;font-size:12px;font-weight:bold;text-align:center;">{{ $seccion['numero'] }}</div>
                            </td>
                        @endif
                        <td valign="middle" style="font-size:12px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:#273C5A;">{{ $seccion['titulo'] }}</td>
                    </tr>
                </table>
            @endif
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px;border:1px solid #dce4ee;border-radius:8px;border-collapse:separate;">
                @foreach ($seccion['campos'] as $campo)
                    @php($largo = in_array($campo['etiqueta'], ['Detalle', 'Pedido', 'Descripción'], true))
                    <tr>
                        @if ($largo)
                            <td colspan="2" style="padding:12px 16px;{{ $loop->last ? '' : 'border-bottom:1px solid #eef2f6;' }}">
                                <div style="font-size:12px;line-height:1.4;color:#526575;">{{ $campo['etiqueta'] }}</div>
                                <div style="margin-top:4px;font-size:14px;line-height:1.6;color:#1e293b;">{!! nl2br(e($campo['valor'])) !!}</div>
                            </td>
                        @else
                            <td valign="top" width="38%" style="padding:10px 12px 10px 16px;font-size:13px;line-height:1.5;color:#526575;word-break:normal;overflow-wrap:normal;{{ $loop->last ? '' : 'border-bottom:1px solid #eef2f6;' }}">{{ $campo['etiqueta'] }}</td>
                            <td valign="top" style="padding:10px 16px 10px 0;font-size:14px;line-height:1.5;font-weight:bold;color:#1e293b;{{ $loop->last ? '' : 'border-bottom:1px solid #eef2f6;' }}">{!! nl2br(e($campo['valor'])) !!}</td>
                        @endif
                    </tr>
                @endforeach
            </table>
        @endforeach

        @foreach ($hoja['notas'] as $nota)
            <p style="margin:0 0 10px;font-size:13px;line-height:1.6;color:#526575;">{{ $nota }}</p>
        @endforeach
    @else
        {{-- Respuesta o propuesta: el texto que redactó el equipo, tal cual. --}}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;">
            <tr>
                <td bgcolor="#f8fafc" style="background-color:#f8fafc;border:1px solid #dce4ee;border-left:4px solid #273C5A;border-radius:8px;padding:20px 22px;font-size:15px;line-height:1.7;color:#1e293b;">
                    @foreach ($parrafos as $parrafo)
                        <p style="margin:0 {{ $loop->last ? '0' : '0 14px' }};">{!! nl2br(e($parrafo)) !!}</p>
                    @endforeach
                </td>
            </tr>
        </table>
        @if ($tipo === 'respuesta' || $tipo === 'propuesta')
            <p style="margin:0;font-size:13px;line-height:1.6;color:#526575;">Conserve este correo como constancia de la comunicación de Horus Group sobre su hoja de reclamación.</p>
        @endif
    @endif
@endsection

@if ($puedeResponder)
    @section('nota_inferior', $tipo === 'aviso_empresa' ? 'Si respondes a este correo, el mensaje llegará al consumidor.' : 'Si tiene dudas, puede responder a este correo: su mensaje llegará a Horus Group.')
@endif
