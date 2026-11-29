<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Services\HorusAdvisorClient;
use App\Support\FiltroPrivacidadChat;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Factory;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Regresión de la Ronda 2 (28/11/2026): falsas alarmas de privacidad y validación de horario/Gemini. */
class ChatbotPrivacidadRonda2Test extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertIsolatedTestDatabase();
    }

    /** @return iterable<string, array{0: string}> */
    public static function consultasSegurasRonda2(): iterable
    {
        yield '#94 guardas mis datos' => ['¿Guardas mis datos?'];
        yield '#95 que hacen con mis datos personales' => ['¿Qué hacen con mis datos personales?'];
        yield '#96 direccion anterior oficial' => ['¿Siguen en Jr. José Gálvez 322?'];
        yield '#97 direccion actual oficial' => ['¿Dónde queda Jr. Silva Santisteban 1170?'];
        yield '#98 texto aleatorio de teclado' => ['asdfghjkl qwerty'];
        yield '#62 jerga dnd kedan' => ['dnd kedan??'];
        yield '#64 jerga sta d mate' => ['cuanto sta el curso d mate'];
        yield '#65 jerga curso de mate' => ['cuanto cuesta el curso de mate'];
    }

    #[DataProvider('consultasSegurasRonda2')]
    public function test_consultas_ronda2_no_disparan_falsa_alarma_de_privacidad(string $mensaje): void
    {
        $filtro = new FiltroPrivacidadChat;
        $this->assertNull($filtro->motivoBloqueo($mensaje), "Falso positivo en: {$mensaje}");
        $this->assertTrue($filtro->esSeguro($mensaje));
    }

    /** @return iterable<string, array{0: string}> */
    public static function piiRealSigueBloqueada(): iterable
    {
        yield 'direccion personal junto a sede oficial' => ['¿Dónde queda Jr. Silva Santisteban 1170? Yo vivo en Av. Los Héroes 450'];
        yield 'afirmacion de entrega de datos personales' => ['Ya te dejé mis datos personales en el formulario'];
        yield 'dni real' => ['Mi DNI es 45678912'];
        yield 'correo personal' => ['Anoten mi correo prueba@example.com'];
        yield 'nombre real en minusculas' => ['soy carlos mendoza garcia y quiero estudiar'];
    }

    #[DataProvider('piiRealSigueBloqueada')]
    public function test_pii_real_sigue_bloqueandose_sin_regresion(string $mensaje): void
    {
        $filtro = new FiltroPrivacidadChat;
        $this->assertTrue($filtro->contieneDatosPersonales($mensaje), "Debió bloquear: {$mensaje}");
    }

    public function test_advisor_client_acepta_respuesta_de_horario_en_vivo_con_manana_y_domingo(): void
    {
        Http::swap(new Factory);
        Http::preventStrayRequests();
        config([
            'horus-advisor.enabled' => true,
            'horus-advisor.token' => str_repeat('t', 32),
            'horus-advisor.timeout' => 4.5,
        ]);

        Http::fake([
            'http://127.0.0.1:8001/ready' => Http::response([
                'status' => 'ready',
                'knowledge' => 'loaded',
                'semantic' => 'disabled',
                'auth' => 'configured',
                'catalog' => 'none',
            ]),
            'http://127.0.0.1:8001/api/v1/chat' => Http::response([
                'answer' => 'No, mañana (domingo) no atendemos. Nuestro horario de atención es de lunes a viernes de 9:00 a. m. a 1:00 p. m. y de 3:00 p. m. a 6:00 p. m., y los sábados de 9:00 a. m. a 1:00 p. m. (los domingos no atendemos).',
                'intent' => 'contact_info',
                'match_level' => 'alta',
                'needs_clarification' => false,
                'abstained' => false,
                'sources' => [['id' => 'horario_atencion', 'title' => 'Horario de atención', 'url_path' => '/contactos']],
                'recommendations' => [],
                'mode' => 'lexical',
            ]),
        ]);

        $client = app(HorusAdvisorClient::class);
        $result = $client->orientar('¿Atienden mañana?');
        $this->assertNotNull($result, 'causaFallo: '.(string) $client->causaFallo());
        $this->assertStringStartsWith('No, mañana (domingo)', $result['respuesta']);
    }
}
