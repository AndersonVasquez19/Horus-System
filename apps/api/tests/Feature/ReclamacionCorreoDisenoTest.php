<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Mail\ReclamacionMail;
use App\Models\Reclamacion;
use App\Support\HojaReclamacion;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mime\Email;
use Tests\TestCase;

/**
 * Diseño del correo del Libro de Reclamaciones: el HTML presenta con la marca de Horus el mismo texto que se guarda
 * como constancia, y la parte de texto plano sigue siendo ese texto exacto.
 */
class ReclamacionCorreoDisenoTest extends TestCase
{
    private const DETALLE = "No recibí el material del curso.\nTipo: esta línea es parte del detalle\n\nSegundo párrafo <b>sin HTML</b>.";

    private function hoja(): string
    {
        config(['reclamaciones.proveedor' => ['razon_social' => 'Horus Group SRL', 'ruc' => '20600000001', 'direccion' => 'Jr. Ficticio 123', 'codigo_libro' => 'LR-001']]);
        $r = new Reclamacion;
        $r->forceFill([
            'numero' => '0007-2026', 'recibida_at' => Carbon::parse('2026-12-20 15:30:00', 'UTC'), 'nombres' => 'Persona',
            'apellidos' => 'Ficticia', 'tipo_documento' => 'dni', 'numero_documento' => '00000000', 'domicilio' => 'Calle Falsa 1',
            'telefono' => '900000000', 'email' => 'persona.ficticia@example.test', 'es_menor' => false, 'bien_tipo' => 'servicio',
            'bien_descripcion' => 'Curso de prueba', 'monto_bien' => '150.00', 'tipo' => 'reclamo', 'detalle' => self::DETALLE,
            'pedido' => 'Que me entreguen el material.', 'canal_respuesta' => 'correo', 'fecha_limite' => Carbon::parse('2027-01-09'),
        ]);

        return HojaReclamacion::cuerpo($r);
    }

    /** Envía de verdad por el transporte `array` para leer el mensaje MIME completo. */
    private function enviar(ReclamacionMail $correo): Email
    {
        config(['mail.default' => 'array']);
        Mail::to('persona.ficticia@example.test')->send($correo);
        $enviados = Mail::mailer('array')->getSymfonyTransport()->messages();
        $ultimo = $enviados->last();
        $this->assertInstanceOf(SentMessage::class, $ultimo);
        $mensaje = $ultimo->getOriginalMessage();
        $this->assertInstanceOf(Email::class, $mensaje);

        return $mensaje;
    }

    public function test_la_copia_de_la_hoja_se_presenta_por_secciones_y_el_texto_plano_es_la_constancia(): void
    {
        $cuerpo = $this->hoja();
        $mensaje = $this->enviar(new ReclamacionMail('Hoja de Reclamación N° 0007-2026', $cuerpo, 'empresa@example.test', 'copia_hoja'));
        $html = (string) $mensaje->getHtmlBody();

        $this->assertSame($cuerpo, $mensaje->getTextBody());
        $this->assertStringContainsString('Recibimos su hoja de reclamación', $html);
        $this->assertStringContainsString('0007-2026', $html);
        $this->assertStringContainsString('Le daremos respuesta a más tardar el <strong>09/01/2027</strong>', $html);
        $this->assertStringContainsString('IDENTIFICACIÓN DEL CONSUMIDOR RECLAMANTE', $html);
        $this->assertStringContainsString('Datos del proveedor', $html);
        $this->assertStringContainsString('Horus Group SRL', $html);
        // El detalle de varias líneas queda entero en su campo, escapado y con sus saltos.
        $this->assertStringContainsString('No recibí el material del curso.<br />'."\n".'Tipo: esta línea es parte del detalle', $html);
        $this->assertStringContainsString('Segundo párrafo &lt;b&gt;sin HTML&lt;/b&gt;.', $html);
        $this->assertStringNotContainsString('<b>sin HTML</b>', $html);
        $this->assertStringContainsString('Conserve esta copia como constancia de su reclamación.', $html);
        $this->assertStringContainsString('puede responder a este correo', $html);
        $this->assertStringNotContainsString('no respondas a esta dirección', $html);
    }

    public function test_leer_devuelve_los_campos_tal_cual_y_el_detalle_multilinea_no_se_parte(): void
    {
        $hoja = HojaReclamacion::leer($this->hoja());

        $this->assertNotNull($hoja);
        $this->assertSame([null, '1. IDENTIFICACIÓN DEL CONSUMIDOR RECLAMANTE', '2. IDENTIFICACIÓN DEL BIEN CONTRATADO', '3. DETALLE DE LA RECLAMACIÓN Y PEDIDO DEL CONSUMIDOR'], array_column($hoja['secciones'], 'titulo'));
        $detalle = array_values(array_filter($hoja['secciones'][3]['campos'], fn (array $c): bool => $c['etiqueta'] === 'Detalle'));
        $this->assertSame(self::DETALLE, $detalle[0]['valor']);
        $this->assertSame(['Conserve esta copia como constancia de su reclamación.'], $hoja['notas']);
        $this->assertNull(HojaReclamacion::leer('Texto libre de una respuesta.'));
    }

    public function test_la_respuesta_va_por_parrafos_en_una_tarjeta(): void
    {
        $texto = "Estimada Persona Ficticia:\n\nRevisamos su caso y le entregaremos el material.\nAtentamente,\nHorus Group";
        $mensaje = $this->enviar(new ReclamacionMail('Respuesta a su reclamación N° 0007-2026', $texto, 'empresa@example.test', 'respuesta'));
        $html = (string) $mensaje->getHtmlBody();

        $this->assertSame($texto, $mensaje->getTextBody());
        $this->assertStringContainsString('Respuesta a su reclamación N° 0007-2026', $html);
        $this->assertStringContainsString('Le hacemos llegar la respuesta de Horus Group', $html);
        $this->assertStringContainsString('Estimada Persona Ficticia:</p>', $html);
        $this->assertStringContainsString('Revisamos su caso y le entregaremos el material.<br />', $html);
        $this->assertStringContainsString('Conserve este correo como constancia', $html);
    }

    public function test_el_aviso_a_la_empresa_destaca_la_introduccion_y_avisa_que_responder_llega_al_consumidor(): void
    {
        $texto = "Se registró una hoja en el Libro de Reclamaciones de la web.\nRespóndela desde el panel administrativo para que quede registrada.\n\n".$this->hoja();
        $mensaje = $this->enviar(new ReclamacionMail('Nueva: Hoja de Reclamación N° 0007-2026', $texto, 'persona.ficticia@example.test', 'aviso_empresa'));
        $html = (string) $mensaje->getHtmlBody();

        $this->assertSame($texto, $mensaje->getTextBody());
        $this->assertStringContainsString('Nueva hoja en el Libro de Reclamaciones', $html);
        $this->assertStringContainsString('Respóndela desde el panel administrativo', $html);
        $this->assertStringContainsString('el mensaje llegará al consumidor', $html);
    }
}
