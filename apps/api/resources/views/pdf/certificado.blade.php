<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>Certificado {{ $certificado->codigo }} &middot; {{ $empresa }}</title>
    <style>
        /* A4 apaisado: 841.89 x 595.28 pt. Todo el diseño usa pt y posiciones absolutas (DomPDF no tiene flex ni grid). */
        @page { margin: 0; }
        html, body { margin: 0; padding: 0; }
        body { font-family: DejaVu Sans, sans-serif; color: #1e293b; }

        .hoja { position: absolute; top: 0; left: 0; width: 842pt; height: 595pt; background-color: #fdfbf6; overflow: hidden; }

        /* Marco: banda azul, filete dorado y línea fina interior */
        .marco-azul { position: absolute; top: 18pt; left: 18pt; right: 18pt; bottom: 18pt; border: 5pt solid #1f3350; }
        .marco-oro { position: absolute; top: 29pt; left: 29pt; right: 29pt; bottom: 29pt; border: 1.5pt solid #c9a24b; }
        .marco-fino { position: absolute; top: 35pt; left: 35pt; right: 35pt; bottom: 35pt; border: 0.5pt solid #b9c3d1; }
        .esquina { position: absolute; width: 20pt; height: 20pt; background-color: #1f3350; border: 1.5pt solid #c9a24b; }
        .esquina-n { top: 19pt; } .esquina-s { bottom: 19pt; } .esquina-o { left: 19pt; } .esquina-e { right: 19pt; }

        .marca-agua { position: absolute; top: 150pt; left: 291pt; width: 260pt; opacity: 0.05; }

        .banda { position: absolute; top: 42pt; left: 0; width: 842pt; text-align: center; }
        .logo { height: 46pt; }
        .institucion { margin-top: 5pt; font-size: 10pt; font-weight: bold; letter-spacing: 5pt; color: #1b4469; text-transform: uppercase; }

        .titulo { position: absolute; top: 112pt; left: 0; width: 842pt; text-align: center; }
        .titulo h1 { margin: 0; font-family: DejaVu Serif, serif; font-size: 34pt; font-weight: bold; letter-spacing: 9pt; color: #1f3350; text-transform: uppercase; }
        .filete { width: 230pt; margin: 9pt auto 0; border-top: 1.2pt solid #c9a24b; height: 0; }
        .rombo { width: 7pt; height: 7pt; margin: -4.4pt auto 0; background-color: #c9a24b; }

        .cuerpo { position: absolute; top: 184pt; left: 70pt; width: 702pt; text-align: center; }
        .otorga { font-size: 9.5pt; letter-spacing: 3pt; text-transform: uppercase; color: #64748b; }
        .estudiante { margin: 9pt 0 0; font-family: DejaVu Serif, serif; font-style: italic; color: #1f3350; }
        .linea-nombre { width: 420pt; margin: 8pt auto 0; border-top: 1pt solid #c9a24b; height: 0; }
        .dni { margin-top: 7pt; font-size: 9pt; letter-spacing: 1pt; color: #64748b; }
        .descripcion { margin: 13pt auto 0; font-size: 11.5pt; line-height: 1.5; color: #334155; }
        .curso-nombre { margin: 6pt auto 0; font-family: DejaVu Serif, serif; font-weight: bold; line-height: 1.2; color: #1b4469; }

        .detalles { margin: 13pt auto 0; border-collapse: collapse; }
        .detalles td { padding: 0 20pt; text-align: center; border-left: 0.8pt solid #d9c58f; }
        .detalles td.primero { border-left: 0; }
        .detalle-etiqueta { font-size: 7.5pt; letter-spacing: 1.6pt; text-transform: uppercase; color: #8a97a8; }
        .detalle-valor { margin-top: 3pt; font-size: 11pt; font-weight: bold; color: #1f3350; }

        /* Pie: código y fecha | firma y sello | QR */
        .pie { position: absolute; left: 70pt; top: 462pt; width: 702pt; border-collapse: collapse; }
        .pie td { vertical-align: bottom; }
        .rotulo { font-size: 7.5pt; letter-spacing: 1.6pt; text-transform: uppercase; color: #8a97a8; }
        .codigo { margin-top: 2pt; font-family: DejaVu Sans Mono, monospace; font-size: 12.5pt; font-weight: bold; color: #1f3350; }
        .fecha { margin-top: 8pt; font-size: 9.5pt; color: #334155; }
        .nota-anulado { margin-top: 7pt; font-size: 8.5pt; font-weight: bold; color: #b91c1c; }
        .firma-linea { width: 210pt; margin: 0 auto 5pt; border-top: 0.9pt solid #334155; height: 0; }
        .firma-cargo { font-size: 10.5pt; font-weight: bold; color: #0f172a; }
        .firma-sub { font-size: 8.5pt; color: #64748b; }
        .qr { width: 70pt; height: 70pt; border: 1pt solid #c9a24b; padding: 3pt; background-color: #ffffff; }
        .qr-texto { font-size: 7pt; line-height: 1.4; color: #64748b; }
        .url { margin-top: 5pt; font-size: 7pt; color: #64748b; }

        /* Sello dorado entre el cuerpo y la firma */
        .sello { position: absolute; top: 432pt; left: 380pt; width: 82pt; height: 70pt; text-align: center; }
        .sello-aro { position: absolute; top: 0; left: 10pt; width: 58pt; height: 58pt; border-radius: 40pt; border: 2.5pt solid #c9a24b; background-color: #fbf3da; }
        .sello-aro-2 { position: absolute; top: 4.5pt; left: 14.5pt; width: 49pt; height: 49pt; border-radius: 40pt; border: 0.8pt solid #1f3350; }
        .sello img { position: absolute; top: 14pt; left: 22pt; width: 34pt; }

        .sello-anulado {
            position: absolute; top: 215pt; left: 250pt; width: 342pt; text-align: center;
            font-size: 62pt; font-weight: bold; letter-spacing: 8pt; color: rgba(185, 28, 28, 0.2);
            border: 6pt solid rgba(185, 28, 28, 0.28); padding: 4pt 0; transform: rotate(-16deg);
        }
    </style>
</head>
<body>
@php
    $logoDataUri = $logoDataUri ?? null;
    $urlVerificacion = $urlVerificacion ?? null;
    $est = $certificado->estudiante;
    $curso = $certificado->curso;
    $conv = $certificado->convocatoria;
    $nombreCompleto = $est ? trim($est->nombres.' '.$est->apellidos) : 'Estudiante';
    $anulado = $certificado->estado === \App\Enums\EstadoCertificado::Anulado;

    $largoNombre = mb_strlen($nombreCompleto);
    $tamNombre = $largoNombre > 40 ? 20 : ($largoNombre > 32 ? 23 : ($largoNombre > 24 ? 27 : 30));
    $largoCurso = mb_strlen((string) ($curso?->nombre ?? ''));
    $tamCurso = $largoCurso > 70 ? 15 : ($largoCurso > 48 ? 18 : 21);

    $detalles = [];
    if ($curso?->duracion_horas) {
        $detalles[] = ['Duración', $curso->duracion_horas.' horas'];
    }
    if ($conv?->fecha_inicio && $conv?->fecha_fin) {
        $detalles[] = ['Convocatoria', $conv->codigo];
        $detalles[] = ['Periodo', $conv->fecha_inicio->format('d/m/Y').' al '.$conv->fecha_fin->format('d/m/Y')];
    }
    if ($certificado->nota_final !== null) {
        $detalles[] = ['Nota final', number_format((float) $certificado->nota_final, 2)];
    }
    if ($certificado->porcentaje_asistencia !== null) {
        $detalles[] = ['Asistencia', number_format((float) $certificado->porcentaje_asistencia, 1).'%'];
    }
@endphp
<div class="hoja">
    <div class="marco-azul"></div>
    <div class="marco-oro"></div>
    <div class="marco-fino"></div>
    <div class="esquina esquina-n esquina-o"></div>
    <div class="esquina esquina-n esquina-e"></div>
    <div class="esquina esquina-s esquina-o"></div>
    <div class="esquina esquina-s esquina-e"></div>

    @if ($logoDataUri)
        <img class="marca-agua" src="{{ $logoDataUri }}" alt="">
    @endif

    <div class="banda">
        @if ($logoDataUri)
            <img class="logo" src="{{ $logoDataUri }}" alt="{{ $empresa }}">
        @endif
        <div class="institucion">{{ $empresa }}</div>
    </div>

    <div class="titulo">
        <h1>Certificado</h1>
        <div class="filete"></div>
        <div class="rombo"></div>
    </div>

    <div class="cuerpo">
        <div class="otorga">Se otorga el presente certificado a</div>
        <div class="estudiante" style="font-size: {{ $tamNombre }}pt;">{{ $nombreCompleto }}</div>
        <div class="linea-nombre"></div>
        <div class="dni">DNI {{ $est?->dni ?? '—' }}</div>

        <div class="descripcion">Por haber culminado satisfactoriamente el curso de especialización</div>
        <div class="curso-nombre" style="font-size: {{ $tamCurso }}pt;">{{ $curso?->nombre ?? 'Curso institucional' }}</div>

        @if (count($detalles) > 0)
            <table class="detalles" align="center">
                <tr>
                    @foreach ($detalles as $i => $detalle)
                        <td class="{{ $i === 0 ? 'primero' : '' }}">
                            <div class="detalle-etiqueta">{{ $detalle[0] }}</div>
                            <div class="detalle-valor">{{ $detalle[1] }}</div>
                        </td>
                    @endforeach
                </tr>
            </table>
        @endif
    </div>

    @if ($logoDataUri)
        <div class="sello">
            <div class="sello-aro"></div>
            <div class="sello-aro-2"></div>
            <img src="{{ $logoDataUri }}" alt="">
        </div>
    @endif

    <table class="pie">
        <tr>
            <td style="width: 31%; text-align: left;">
                <div class="rotulo">Código de verificación</div>
                <div class="codigo">{{ $certificado->codigo }}</div>
                <div class="fecha">Emitido el {{ \App\Support\HoraLocal::formato($certificado->emitido_en, 'd/m/Y') }}</div>
                @if ($urlVerificacion && ! $anulado)
                    <div class="url">Verifica este certificado en<br><strong>{{ $urlVerificacion }}</strong></div>
                @endif
                @if ($anulado)
                    <div class="nota-anulado">Documento sin validez (anulado)</div>
                @endif
            </td>
            <td style="width: 38%; text-align: center;">
                <div class="firma-linea"></div>
                <div class="firma-cargo">Dirección Académica</div>
                <div class="firma-sub">{{ $empresa }}</div>
            </td>
            <td style="width: 31%; text-align: right;">
                <table align="right" style="border-collapse: collapse;">
                    <tr>
                        <td style="vertical-align: bottom; text-align: right; padding-right: 8pt;">
                            <div class="qr-texto">Escanea el<br>código QR<br>para verificar</div>
                        </td>
                        <td style="vertical-align: bottom;">
                            <img class="qr" src="{{ $qrDataUri }}" alt="QR de verificación">
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>

    @if ($anulado)
        <div class="sello-anulado">ANULADO</div>
    @endif
</div>
</body>
</html>
