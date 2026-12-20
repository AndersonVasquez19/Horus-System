<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>
    <title>
        @hasSection('title')
            @yield('title')
        @else
            Documento Institucional &middot; {{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}
        @endif
    </title>
    <style>
        /* ==========================================================================
           Configuración de Página y Márgenes (DomPDF)
           ========================================================================== */
        @page {
            margin: 18mm 14mm 16mm 14mm;
            size: @yield('page_size', 'a4 portrait');
        }

        * {
            box-sizing: border-box;
        }

        body {
            font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
            font-size: 8.5pt;
            line-height: 1.4;
            color: #172B3A;
            background-color: #FFFFFF;
            margin: 0;
            padding: 0;
        }

        /* ==========================================================================
           Encabezado Institucional (2 columnas, compatible con DomPDF)
           ========================================================================== */
        .header-container {
            margin-bottom: 14px;
            padding-bottom: 10px;
            border-bottom: 2px solid #273C5A;
        }

        .header-table {
            width: 100%;
            border-collapse: collapse;
        }

        .header-table td {
            border: none;
            padding: 0;
            vertical-align: middle;
        }

        .header-brand-table {
            border-collapse: collapse;
        }

        .header-brand-table td {
            border: none;
            padding: 0;
            vertical-align: middle;
        }

        .header-logo {
            max-height: 40px;
            width: auto;
            display: block;
            margin-right: 10px;
        }

        .header-institution {
            font-size: 10pt;
            font-weight: bold;
            letter-spacing: 1.2px;
            color: #273C5A;
            margin: 0 0 2px 0;
            text-transform: uppercase;
        }

        .header-brand-tag {
            font-size: 7pt;
            letter-spacing: 0.6px;
            color: #9A772A;
            text-transform: uppercase;
            margin: 0;
        }

        .header-title {
            font-size: 13pt;
            font-weight: bold;
            color: #273C5A;
            margin: 0 0 2px 0;
            letter-spacing: 0.3px;
            text-transform: uppercase;
            text-align: right;
        }

        .header-subtitle {
            font-size: 8pt;
            color: #64748B;
            margin: 0;
            font-weight: normal;
            text-align: right;
        }

        .header-accent-bar {
            height: 2.5px;
            background-color: #C9A24B;
            margin-top: 8px;
            width: 56px;
            margin-left: auto;
        }

        /* ==========================================================================
           Bloque de Información y Metadatos
           ========================================================================== */
        .meta-card {
            background-color: #F7F9FC;
            border: 1px solid #DCE4EE;
            border-left: 3px solid #C9A24B;
            border-radius: 5px;
            padding: 8px 12px;
            margin-bottom: 12px;
            font-size: 8pt;
        }

        .meta-table {
            width: 100%;
            border-collapse: collapse;
        }

        .meta-table td {
            padding: 3px 6px;
            vertical-align: top;
            font-size: 8pt;
            border: none;
            line-height: 1.35;
        }

        .meta-label {
            color: #64748B;
            font-size: 7.5pt;
            font-weight: normal;
            display: block;
            margin-bottom: 1px;
        }

        .meta-value {
            color: #172B3A;
            font-size: 8pt;
            font-weight: bold;
        }

        .meta-notice {
            margin-top: 6px;
            padding-top: 6px;
            border-top: 1px dashed #CBD5E1;
            color: #854D0E;
            font-size: 7.5pt;
            font-weight: bold;
            line-height: 1.3;
        }

        .section-title {
            font-size: 9.5pt;
            font-weight: bold;
            color: #273C5A;
            text-transform: uppercase;
            letter-spacing: 0.4px;
            margin: 14px 0 6px 0;
            padding-bottom: 3px;
            border-bottom: 1px solid #DCE4EE;
        }

        .order-note {
            font-size: 7.5pt;
            color: #64748B;
            margin: 4px 0 8px 0;
        }

        /* ==========================================================================
           Tablas de Datos
           ========================================================================== */
        .data-table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 4px;
            font-size: 8pt;
        }

        .data-table thead {
            display: table-header-group;
        }

        .data-table tr {
            page-break-inside: avoid;
        }

        .data-table th {
            background-color: #273C5A;
            color: #FFFFFF;
            font-weight: bold;
            font-size: 7.5pt;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            padding: 7px 8px;
            border-top: 1px solid #273C5A;
            border-bottom: 1px solid #273C5A;
            border-left: none;
            border-right: none;
        }

        .data-table td {
            padding: 6px 8px;
            border-bottom: 1px solid #E2E8F0;
            border-top: none;
            border-left: none;
            border-right: none;
            color: #172B3A;
            vertical-align: middle;
            overflow-wrap: break-word;
            word-wrap: break-word;
        }

        .data-table tbody tr:nth-child(even) {
            background-color: #F8FAFC;
        }

        .data-table tbody tr:nth-child(odd) {
            background-color: #FFFFFF;
        }

        .data-table tfoot tr td {
            background-color: #EEF3F8;
            color: #273C5A;
            font-weight: bold;
            font-size: 8pt;
            padding: 7px 8px;
            border-top: 2px solid #273C5A;
            border-bottom: 1px solid #CBD5E1;
        }

        .kpi-table {
            width: 100%;
            border-collapse: separate;
            border-spacing: 6px 0;
            margin: 0 -6px 10px -6px;
        }

        .kpi-card {
            background-color: #F7F9FC;
            border: 1px solid #DCE4EE;
            border-top: 2.5px solid #273C5A;
            border-radius: 5px;
            padding: 6px 10px;
            text-align: left;
            vertical-align: top;
        }

        .kpi-label {
            display: block;
            font-size: 7pt;
            text-transform: uppercase;
            letter-spacing: 0.4px;
            color: #64748B;
            margin-bottom: 2px;
        }

        .kpi-value {
            display: block;
            font-size: 10.5pt;
            font-weight: bold;
            color: #273C5A;
        }

        /* ==========================================================================
           Sistema Booktabs (Reportes Ejecutivos PDF — Editorial Financiero)
           ========================================================================== */
        .bt-scope {
            font-family: 'DejaVu Sans', Helvetica, Arial, sans-serif;
        }

        .bt-masthead-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 14px;
        }

        .bt-masthead-table td {
            border: none;
            padding: 0;
            vertical-align: middle;
        }

        .bt-brand-table {
            border-collapse: collapse;
        }

        .bt-brand-table td {
            border: none;
            padding: 0;
            vertical-align: middle;
        }

        .bt-logo {
            height: 38px;
            width: auto;
            display: block;
            margin-right: 12px;
        }

        .bt-title {
            font-size: 15pt;
            font-weight: bold;
            color: #0F172A;
            letter-spacing: -0.2px;
            margin: 0 0 2px 0;
            line-height: 1.2;
        }

        .bt-subtitle {
            font-size: 8pt;
            color: #475569;
            margin: 0;
            line-height: 1.3;
        }

        .bt-meta-table {
            border-collapse: collapse;
            margin-left: auto;
        }

        .bt-meta-table td {
            padding: 2px 0 2px 10px;
            font-size: 7.5pt;
            color: #64748B;
            text-align: right;
            border: none;
            white-space: nowrap;
        }

        .bt-meta-table td.bt-meta-val {
            color: #0F172A;
            font-weight: bold;
        }

        .bt-kpi-table {
            width: 100%;
            border-collapse: collapse;
            border-top: 1px solid #CBD5E1;
            border-bottom: 1px solid #CBD5E1;
            margin-bottom: 14px;
            background-color: #F8FAFC;
        }

        .bt-kpi-table td {
            padding: 8px 12px;
            border: none;
            border-right: 1px solid #E2E8F0;
            vertical-align: top;
        }

        .bt-kpi-table td:last-child {
            border-right: none;
            text-align: right;
        }

        .bt-kpi-lbl {
            display: block;
            font-size: 6.8pt;
            text-transform: uppercase;
            letter-spacing: 0.6px;
            color: #64748B;
            margin-bottom: 3px;
        }

        .bt-kpi-val {
            display: block;
            font-size: 11.5pt;
            font-weight: bold;
            color: #0F172A;
        }

        .bt-notice {
            font-size: 7.5pt;
            color: #92400E;
            padding: 4px 0 10px 0;
            margin: 0;
        }

        .bt-table {
            width: 100%;
            border-collapse: collapse;
            font-size: 8pt;
        }

        .bt-table thead {
            display: table-header-group;
        }

        .bt-table tr {
            page-break-inside: avoid;
        }

        .bt-table thead th {
            background-color: #FFFFFF;
            color: #0F172A;
            padding: 7px 10px 8px 10px;
            border-top: 2px solid #0F172A;
            border-bottom: 1px solid #0F172A;
            border-left: none;
            border-right: none;
            vertical-align: bottom;
            font-weight: bold;
        }

        .bt-th-main {
            display: block;
            font-size: 7.8pt;
            font-weight: bold;
            color: #0F172A;
        }

        .bt-th-sub {
            display: block;
            font-size: 6.5pt;
            font-weight: normal;
            color: #64748B;
            margin-top: 1.5px;
        }

        .bt-table tbody td {
            padding: 8.5px 10px;
            border-bottom: 1px solid #E5E7EB;
            border-top: none;
            border-left: none;
            border-right: none;
            color: #1E293B;
            vertical-align: middle;
        }

        .bt-table tfoot td {
            padding: 9px 10px;
            background-color: #F8FAFC;
            color: #0F172A;
            font-weight: bold;
            font-size: 8.2pt;
            border-top: 1.5px solid #0F172A;
            border-bottom: 3px double #0F172A;
            border-left: none;
            border-right: none;
        }

        .bt-prim {
            display: block;
            font-weight: bold;
            color: #0F172A;
            font-size: 8pt;
            line-height: 1.25;
        }

        .bt-sec {
            display: block;
            font-size: 6.8pt;
            letter-spacing: 0.3px;
            color: #64748B;
            margin-top: 2px;
        }

        .bt-bar-track {
            width: 72px;
            height: 3.5px;
            background-color: #E2E8F0;
            margin-top: 3px;
            margin-left: auto;
        }

        .bt-bar-fill {
            height: 3.5px;
            background-color: #273C5A;
        }

        .bt-bar-fill-warn {
            background-color: #D97706;
        }

        .bt-bar-fill-err {
            background-color: #DC2626;
        }

        .bt-table tbody td.bt-st-ok, .bt-st-ok { color: #166534; font-weight: bold; }
        .bt-table tbody td.bt-st-warn, .bt-st-warn { color: #B45309; font-weight: bold; }
        .bt-table tbody td.bt-st-err, .bt-st-err { color: #B91C1C; font-weight: bold; }
        .bt-table tbody td.bt-st-muted, .bt-st-muted { color: #475569; font-weight: bold; }

        .data-table-empty {
            text-align: center;
            padding: 18px 12px;
            color: #64748B;
            font-style: italic;
        }

        /* ==========================================================================
           Badges y Pastillas de Estado
           ========================================================================== */
        .badge {
            display: inline-block;
            padding: 2px 7px;
            font-size: 7pt;
            font-weight: bold;
            text-transform: uppercase;
            letter-spacing: 0.3px;
            border-radius: 4px;
            text-align: center;
            white-space: nowrap;
        }

        .badge-success {
            background-color: #DCFCE7;
            color: #15803D;
            border: 1px solid #BBF7D0;
        }

        .badge-warning {
            background-color: #FEF9C3;
            color: #854D0E;
            border: 1px solid #FEF08A;
        }

        .badge-danger {
            background-color: #FEE2E2;
            color: #B91C1C;
            border: 1px solid #FECACA;
        }

        .badge-neutral {
            background-color: #F1F5F9;
            color: #475569;
            border: 1px solid #E2E8F0;
        }

        /* ==========================================================================
           Utilidades de Alineación y Texto
           ========================================================================== */
        .text-center { text-align: center; }
        .text-left { text-align: left; }
        .text-right { text-align: right; }
        .font-semibold { font-weight: bold; }
        .font-bold { font-weight: bold; }
        .text-muted { color: #64748B; }
        .text-dark { color: #172B3A; }

        /* ==========================================================================
           Pie de Página Fijo (Todas las páginas)
           ========================================================================== */
        .pdf-footer {
            position: fixed;
            bottom: -11mm;
            left: 0;
            right: 0;
            height: 7mm;
            border-top: 1px solid #CBD5E1;
            padding-top: 3px;
            font-size: 7pt;
            color: #64748B;
        }

        .footer-table {
            width: 100%;
            border-collapse: collapse;
        }

        .footer-table td {
            padding: 0;
            border: none;
            font-size: 7pt;
            color: #64748B;
            vertical-align: middle;
        }

        .page-number:after {
            content: counter(page);
        }

        @yield('extra_css')
    </style>
</head>
<body>

    {{-- Pie de página institucional visible en todas las páginas --}}
    @include('pdf.footer')

    {{-- Contenido principal del documento --}}
    <main>
        @yield('content')
    </main>

</body>
</html>
