<div class="pdf-footer">
    <table class="footer-table">
        <tr>
            <td class="text-left" style="width: 45%;">
                <strong style="color: #273C5A;">{{ mb_strtoupper(\App\Support\ConfiguracionSistema::nombreEmpresa()) }}</strong> &bull; Gesti&oacute;n Acad&eacute;mica
            </td>
            <td class="text-center" style="width: 30%;">
                @yield('documento_identificador', $documentoIdentificador ?? 'Documento Oficial')
            </td>
            <td class="text-right" style="width: 25%;">
                Página <span class="page-number"></span>
            </td>
        </tr>
    </table>
</div>
