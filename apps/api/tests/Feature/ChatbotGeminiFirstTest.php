<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Services\HorusAdvisorClient;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ChatbotGeminiFirstTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);
    }

    public function test_timeout_por_defecto_cubre_gemini_first_con_contexto_completo(): void
    {
        $this->assertSame(4.5, (float) config('horus-advisor.timeout'));
    }

    public function test_acepta_respuesta_gemini_first_y_usa_fallback_local_si_hay_rechazo(): void
    {
        config([
            'horus-advisor.enabled' => true,
            'horus-advisor.url' => 'http://127.0.0.1:8001',
            'horus-advisor.token' => str_repeat('t', 40),
        ]);

        $fallbackLocal = [
            'answer' => 'Se aceptan transferencias bancarias, Yape, Plin, tarjetas de crédito o débito y pago en efectivo en la sede de Cajamarca. Confirma los datos de pago directamente con un asesor.',
            'intent' => 'faq',
            'mode' => 'lexical',
            'match_level' => 'alta',
            'abstained' => false,
            'needs_clarification' => false,
            'clarification_question' => null,
            'sources' => [[
                'id' => 'faq_medios_pago',
                'title' => 'Medios de pago',
                'url_path' => '/legales/preguntas-frecuentes',
            ]],
            'recommendations' => [],
            'suggestions' => [],
        ];

        Http::fake([
            '*/ready' => Http::response([
                'status' => 'ready', 'knowledge' => 'loaded', 'auth' => 'configured', 'catalog' => 'none', 'semantic' => 'disabled',
            ]),
            '*/api/v1/chat' => Http::sequence()
                ->push([
                    ...$fallbackLocal,
                    'answer' => 'Aceptamos transferencias bancarias, Yape, Plin, tarjetas de crédito o débito y efectivo en la sede de Cajamarca.',
                    'generator' => 'gemini',
                    'fallback' => $fallbackLocal,
                ])
                ->push([
                    ...$fallbackLocal,
                    'answer' => 'El curso cuesta S/ 250 y aceptamos Yape.',
                    'generator' => 'gemini',
                    'fallback' => $fallbackLocal,
                ]),
        ]);

        $client = app(HorusAdvisorClient::class);

        $ok = $client->orientar('¿Cómo puedo pagar?');
        $this->assertNotNull($ok);
        $this->assertSame('gemini', $client->motorRespuesta());

        $rechazado = $client->orientar('¿Cuánto cuesta y cómo pago?');
        $this->assertNotNull($rechazado);
        $this->assertSame('local_por_rechazo', $client->motorRespuesta());
        $this->assertStringNotContainsString('S/', $rechazado['respuesta']);
        $this->assertStringContainsString('Yape', $rechazado['respuesta']);
    }
}
