<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Services\HorusAdvisorClient;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Ronda 3, fase D (30/11/2026): «¿El convenio con CORLAD ya venció?» recibe «No.» delante de la vigencia verificada,
 * la frase con «Dr.» ya no se corta y los dos convenios con enfermeros salen como dos bloques verificados.
 * El «Sí.»/«No.» solo se acepta delante de un texto verificado exacto: no exime texto inventado.
 */
class HorusConveniosVigenciaTest extends TestCase
{
    use RefreshDatabase;

    private const CORLAD = ['id' => 'convenio_administracion', 'title' => 'Colegio Regional de Licenciados en Administración de Cajamarca', 'url_path' => '/#convenios'];

    private const CAJAMARCA = ['id' => 'convenio_enfermeria', 'title' => 'Colegio de Enfermeros de Cajamarca - CR XIII', 'url_path' => '/#convenios'];

    private const LIBERTAD = ['id' => 'convenio_enfermeria_libertad', 'title' => 'Colegio de Enfermeros del Perú - CR II La Libertad', 'url_path' => '/#convenios'];

    /** @param list<array{id: string, title: string, url_path: string}> $fuentes */
    private function aceptada(string $respuesta, array $fuentes): bool
    {
        config([
            'horus-advisor.enabled' => true,
            'horus-advisor.url' => 'http://127.0.0.1:8001',
            'horus-advisor.token' => str_repeat('t', 32),
            'horus-advisor.signing_key' => str_repeat('k', 32),
        ]);
        Http::preventStrayRequests();
        Http::fake([
            '*/ready' => Http::response(['status' => 'ready', 'knowledge' => 'loaded', 'auth' => 'configured', 'semantic' => 'disabled', 'catalog' => 'none']),
            '*/api/v1/chat' => Http::response([
                'answer' => $respuesta, 'intent' => 'agreement_info', 'mode' => 'lexical', 'match_level' => 'alta',
                'abstained' => false, 'needs_clarification' => false, 'recommendations' => [], 'sources' => $fuentes,
            ]),
        ]);
        $cliente = app(HorusAdvisorClient::class);
        $resultado = $cliente->orientar('¿El convenio ya venció?');

        return $resultado !== null && $cliente->respuestaCacheValida($resultado);
    }

    /** @return iterable<string, array{string, list<array{id: string, title: string, url_path: string}>}> */
    public static function respuestasVerificadas(): iterable
    {
        yield 'no delante de la vigencia' => ['No. Colegio Regional de Licenciados en Administración de Cajamarca: el convenio está vigente hasta el 10 de diciembre del 2026.', [self::CORLAD]];
        yield 'sí delante de la frase vencida' => ['Sí. Según nuestra información, la vigencia de este convenio fue hasta el 20 de noviembre del 2026, y si se renovó lo confirma un asesor.', [self::CAJAMARCA]];
        yield 'frase con Dr. sin cortar' => ['La empresa Horus Group SRL firma convenio con el Colegio Regional de Licenciados en Administración de Cajamarca - CORLAD - a través de su representante el Decano Dr. José Luis Medina para la realización de talleres, charlas, cursos y diplomados en las distintas ramas de las Ciencias Administrativas.', [self::CORLAD]];
        yield 'dos convenios con enfermeros' => [
            "Colegio de Enfermeros de Cajamarca - CR XIII: según nuestra información, su vigencia fue hasta el 20 de noviembre del 2026; si se renovó lo confirma un asesor.\n\n"
            .'Colegio de Enfermeros del Perú - CR II La Libertad: el convenio está vigente hasta el 4 de junio del 2029.',
            [self::CAJAMARCA, self::LIBERTAD],
        ];
    }

    /** @param list<array{id: string, title: string, url_path: string}> $fuentes */
    #[DataProvider('respuestasVerificadas')]
    public function test_la_vigencia_verificada_pasa_la_compuerta(string $respuesta, array $fuentes): void
    {
        $this->assertTrue($this->aceptada($respuesta, $fuentes));
    }

    /** @return iterable<string, array{string, list<array{id: string, title: string, url_path: string}>}> */
    public static function respuestasAlteradas(): iterable
    {
        yield 'fecha inventada' => ['No. Colegio Regional de Licenciados en Administración de Cajamarca: el convenio está vigente hasta el 10 de diciembre del 2030.', [self::CORLAD]];
        yield 'otro convenio citado' => ['No. Colegio Regional de Licenciados en Administración de Cajamarca: el convenio está vigente hasta el 10 de diciembre del 2026.', [self::LIBERTAD]];
        yield 'prefijo distinto' => ['Claro. Colegio Regional de Licenciados en Administración de Cajamarca: el convenio está vigente hasta el 10 de diciembre del 2026.', [self::CORLAD]];
    }

    /** @param list<array{id: string, title: string, url_path: string}> $fuentes */
    #[DataProvider('respuestasAlteradas')]
    public function test_el_prefijo_no_exime_texto_alterado(string $respuesta, array $fuentes): void
    {
        $this->assertFalse($this->aceptada($respuesta, $fuentes));
    }
}
