@php
    $logoFile = public_path('assets/images/index/logos/logo-horus.png');
    $logoData = file_exists($logoFile) ? 'data:image/png;base64,' . base64_encode(file_get_contents($logoFile)) : null;
@endphp

<div class="header-container">
    <table class="header-table">
        <tr>
            <td style="width: 44%;">
                <table class="header-brand-table">
                    <tr>
                        @if ($logoData)
                            <td>
                                <img src="{{ $logoData }}" class="header-logo" alt="{{ \App\Support\ConfiguracionSistema::nombreEmpresa() }}">
                            </td>
                        @endif
                        <td>
                            <div class="header-institution">{{ mb_strtoupper(\App\Support\ConfiguracionSistema::nombreEmpresa()) }}</div>
                            <div class="header-brand-tag">Gesti&oacute;n Acad&eacute;mica</div>
                        </td>
                    </tr>
                </table>
            </td>
            <td style="width: 56%;">
                <div class="header-title">{{ $titulo ?? 'Reporte Administrativo' }}</div>
                @if (!empty($subtitulo))
                    <div class="header-subtitle">{{ $subtitulo }}</div>
                @endif
                <div class="header-accent-bar"></div>
            </td>
        </tr>
    </table>
</div>
