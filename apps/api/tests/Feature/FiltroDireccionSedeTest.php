<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Support\FiltroPrivacidadChat;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * La excepción de privacidad es solo para las direcciones publicadas de Horus Group (sede actual y anterior) con su
 * número exacto: otro número en esas calles es la dirección de otra persona. Todas las frases son inventadas.
 */
class FiltroDireccionSedeTest extends TestCase
{
    public static function direccionesAjenas(): iterable
    {
        foreach ([
            'otro número' => 'Jr. Silva Santisteban 999',
            'número que empieza igual' => 'Jr. Silva Santisteban 11705',
            'con N°' => 'Jr. Silva Santisteban N° 45',
            'con coma' => 'Jr. Silva Santisteban, 452',
            'con almohadilla' => 'Jr. Silva Santisteban # 12',
            'con nro.' => 'jr silva santisteban nro. 80',
            'con la palabra número' => 'Jirón Silva Santisteban número 700',
            'sede anterior, otro número' => 'Jr. José Gálvez 500',
            'sede anterior, número que empieza igual' => 'Jr. José Gálvez N.° 3225',
        ] as $nombre => $direccion) {
            yield $nombre => [$direccion];
        }
    }

    public static function direccionesPublicadas(): iterable
    {
        foreach ([
            'sede' => '¿La sede está en Jr. Silva Santisteban 1170?',
            'sede con coma' => '¿Están en Jr. Silva Santisteban, 1170?',
            'sede con N.°' => '¿Atienden en el Jirón Silva Santisteban N.° 1170?',
            'sede y barrio' => '¿Es en Jr. Silva Santisteban 1170 - Barrio San Sebastián?',
            'calle sin número' => '¿Quedan en el Jr. Silva Santisteban?',
            'solo el barrio' => '¿Están en el Barrio San Sebastián?',
            'sede anterior' => '¿Siguen en Jr. José Gálvez N.° 322?',
        ] as $nombre => $consulta) {
            yield $nombre => [$consulta];
        }
    }

    #[DataProvider('direccionesAjenas')]
    public function test_otro_numero_en_esas_calles_se_bloquea_al_entrar_y_al_salir(string $direccion): void
    {
        $filtro = new FiltroPrivacidadChat;

        $this->assertNotNull($filtro->motivoBloqueo('Quiero que me envíen el certificado a '.$direccion));
        $this->assertTrue($filtro->contieneDatosPrivadosEnRespuesta('La persona está en '.$direccion.'.'));
    }

    #[DataProvider('direccionesPublicadas')]
    public function test_las_direcciones_publicadas_siguen_permitidas(string $consulta): void
    {
        $filtro = new FiltroPrivacidadChat;

        $this->assertNull($filtro->motivoBloqueo($consulta));
        $this->assertFalse($filtro->contieneDatosPrivadosEnRespuesta($consulta));
    }
}
