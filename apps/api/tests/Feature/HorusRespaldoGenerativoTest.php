<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Services\AsistenteVirtualService;
use App\Services\HorusAdvisorClient;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Factory;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Si Laravel descarta una redacción generativa, usa la respuesta local que la acompaña, validada con la MISMA
 * compuerta. Además, cada consulta deja un identificador aleatorio común y el motor usado, sin texto.
 */
class HorusRespaldoGenerativoTest extends TestCase
{
    use RefreshDatabase;

    private const LOCAL = 'Horus ofrece orientación sobre cursos y formación.';

    private const GENERATIVA = 'Tenemos orientación sobre cursos y formación para ti.';

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertIsolatedTestDatabase();
        Http::swap(new Factory);
        Http::preventStrayRequests();
        config(['horus-advisor.enabled' => true, 'horus-advisor.token' => str_repeat('t', 32), 'horus-advisor.allowed_hosts' => []]);
        $segundos = 0.0;
        $this->app->instance(HorusAdvisorClient::class, new HorusAdvisorClient(reloj: static function () use (&$segundos): float {
            return $segundos += 0.001;
        }));
    }

    public function test_una_redaccion_valida_se_entrega_tal_cual(): void
    {
        $this->fake($this->generativa(self::GENERATIVA));
        $client = app(HorusAdvisorClient::class);

        $this->assertSame(self::GENERATIVA, $client->orientar('Orientame sobre cursos')['respuesta'] ?? null);
        $this->assertSame('gemini', $client->motorRespuesta());
    }

    /** Azure OpenAI (03/12/2026) usa el mismo contrato: su redacción trae respaldo local y Laravel la valida igual. */
    public function test_azure_se_reconoce_como_motor_generativo_con_respaldo(): void
    {
        $this->fake(['generator' => 'azure'] + $this->generativa(self::GENERATIVA));
        $client = app(HorusAdvisorClient::class);
        $this->assertSame(self::GENERATIVA, $client->orientar('Orientame sobre cursos')['respuesta'] ?? null);
        $this->assertSame('azure', $client->motorRespuesta());
    }

    public function test_si_rechaza_la_redaccion_de_azure_responde_con_la_local(): void
    {
        $this->fake(['generator' => 'azure'] + $this->generativa('Hay cupos disponibles.'));
        $client = app(HorusAdvisorClient::class);
        $this->assertSame(self::LOCAL, $client->orientar('Orientame sobre cursos')['respuesta'] ?? null);
        $this->assertSame('local_por_rechazo', $client->motorRespuesta());
    }

    /** El intérprete de Horus AI (04/12/2026) cambia la ficha sin redactar: se registra como motor «interprete». */
    public function test_el_cambio_del_interprete_se_registra_como_motor_propio(): void
    {
        $this->fake(['interpreted' => 'cambio'] + $this->local(self::LOCAL));
        $client = app(HorusAdvisorClient::class);
        $this->assertSame(self::LOCAL, $client->orientar('Orientame sobre cursos')['respuesta'] ?? null);
        $this->assertSame('interprete', $client->motorRespuesta());
    }

    public function test_una_marca_de_interprete_desconocida_no_cambia_el_motor(): void
    {
        $this->fake(['interpreted' => 'otra'] + $this->local(self::LOCAL));
        $client = app(HorusAdvisorClient::class);
        $client->orientar('Orientame sobre cursos');
        $this->assertSame('local', $client->motorRespuesta());
    }

    public function test_un_motor_desconocido_se_trata_como_local_sin_respaldo(): void
    {
        $this->fake(['generator' => 'otro'] + $this->generativa(self::GENERATIVA));
        $client = app(HorusAdvisorClient::class);
        $client->orientar('Orientame sobre cursos');
        $this->assertNotSame('otro', $client->motorRespuesta());
    }

    public static function redaccionesRechazadas(): iterable
    {
        yield 'afirma cupos' => ['Hay cupos disponibles.', 'disponibilidad_no_evidenciada'];
        yield 'pide el correo' => ['Envíanos tu correo para ayudarte.', 'peticion_datos'];
        yield 'cifra inventada' => ['El curso dura 45 días.', 'cifra_sin_evidencia'];
        yield 'dominio ajeno' => ['Visita bcp.com para pagar.', 'enlace_invalido'];
    }

    #[DataProvider('redaccionesRechazadas')]
    public function test_si_rechaza_la_redaccion_responde_con_la_local(string $redaccion, string $subcausa): void
    {
        Log::spy();
        $this->fake($this->generativa($redaccion));
        $client = app(HorusAdvisorClient::class);

        $resultado = $client->orientar('Orientame sobre cursos');

        $this->assertSame(self::LOCAL, $resultado['respuesta'] ?? null);
        $this->assertSame('advisor', $resultado['fuente'] ?? null);
        $this->assertSame('local_por_rechazo', $client->motorRespuesta());
        $this->assertNull($client->causaFallo());
        $this->assertNull($client->motivoContingencia());
        Log::shouldHaveReceived('info')->withArgs(static fn (string $evento, array $datos): bool => $evento === 'chatbot.redaccion_descartada'
            && $datos['subcausa'] === $subcausa && preg_match('/\A[a-f0-9]{32}\z/', $datos['rid']) === 1
            && ! str_contains((string) json_encode($datos), $redaccion))->once();
    }

    public function test_el_respaldo_pasa_por_la_misma_compuerta(): void
    {
        $this->fake($this->generativa('Hay cupos disponibles.', $this->local('El curso dura 45 días.')));
        $client = app(HorusAdvisorClient::class);

        $this->assertNull($client->orientar('Orientame sobre cursos'));
        $this->assertSame('validacion', $client->causaFallo());
        $this->assertSame('respuesta_rechazada', $client->motivoContingencia());
    }

    public function test_una_respuesta_local_no_puede_traer_respaldo(): void
    {
        $respuesta = $this->local('Hay cupos disponibles.') + ['fallback' => $this->local(self::LOCAL)];
        $this->fake($respuesta);

        $this->assertNull(app(HorusAdvisorClient::class)->orientar('Orientame sobre cursos'));
    }

    public function test_un_rechazo_estructural_tambien_deja_subcausa(): void
    {
        $this->fake(array_replace($this->local(self::LOCAL), ['sources' => []]));
        $client = app(HorusAdvisorClient::class);

        $this->assertNull($client->orientar('Orientame sobre cursos'));
        $this->assertSame('sin_fuentes', $client->subcausaValidacion());
    }

    public function test_cada_consulta_registra_identificador_comun_y_motor_sin_texto(): void
    {
        Log::spy();
        $this->fake($this->generativa(self::GENERATIVA));
        $asistente = app(AsistenteVirtualService::class);

        $asistente->procesarMensaje('Orientame sobre cursos zzqx', 'sesion-motor', 'public:browser');

        $enviados = Http::recorded()->map(static fn (array $par): string => $par[0]->header('X-Horus-Request-Id')[0] ?? '')->unique()->values();
        $this->assertCount(1, $enviados);
        $this->assertMatchesRegularExpression('/\A[a-f0-9]{32}\z/', $enviados[0]);
        Log::shouldHaveReceived('info')->withArgs(static fn (string $evento, array $datos): bool => $evento === 'chatbot.consulta'
            && $datos === ['rid' => $enviados[0], 'motor' => 'gemini'])->once();
    }

    public function test_un_envio_repetido_se_registra_como_cache(): void
    {
        Log::spy();
        $this->fake($this->generativa(self::GENERATIVA));
        $asistente = app(AsistenteVirtualService::class);

        $asistente->procesarMensaje('Orientame sobre cursos', 'sesion-repetida', 'public:browser');
        $asistente->procesarMensaje('Orientame sobre cursos', 'sesion-repetida', 'public:browser');

        Log::shouldHaveReceived('info')->with('chatbot.consulta', ['rid' => null, 'motor' => 'cache'])->once();
    }

    /** @param array<string, mixed> $respuesta */
    private function fake(array $respuesta): void
    {
        Http::fake(fn (Request $request) => Http::response(str_ends_with($request->url(), '/ready')
            ? ['status' => 'ready', 'knowledge' => 'loaded', 'auth' => 'configured', 'semantic' => 'disabled', 'catalog' => 'none']
            : $respuesta));
    }

    /** @return array<string, mixed> */
    private function local(string $texto): array
    {
        return ['answer' => $texto, 'intent' => 'training_info', 'mode' => 'lexical', 'match_level' => 'alta', 'abstained' => false,
            'needs_clarification' => false, 'recommendations' => [],
            'sources' => [['id' => 'formacion', 'title' => 'Formación', 'url_path' => '/educacion/cursos']]];
    }

    /**
     * @param  array<string, mixed>|null  $respaldo
     * @return array<string, mixed>
     */
    private function generativa(string $texto, ?array $respaldo = null): array
    {
        return $this->local($texto) + ['generator' => 'gemini', 'fallback' => $respaldo ?? $this->local(self::LOCAL)];
    }
}
