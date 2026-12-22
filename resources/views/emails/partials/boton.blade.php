{{-- Botón "a prueba de Outlook" (tabla + enlace). Variables: $url (obligatoria) y $texto. --}}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:26px auto;">
    <tr>
        <td align="center" bgcolor="#273C5A" style="background-color:#273C5A;border-radius:8px;border-bottom:2px solid #C9A24B;">
            <a href="{{ $url }}" style="display:inline-block;padding:13px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:8px;">{{ $texto }}</a>
        </td>
    </tr>
</table>
