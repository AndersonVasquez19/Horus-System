<?php

namespace Tests\Feature;

use App\Models\ChatLog;
use App\Models\User;
use App\Services\AsistenteVirtualService;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\Concerns\ChatPublicoBff;
use Tests\TestCase;

class AsistenteVirtualTest extends TestCase
{
    use RefreshDatabase;
    use ChatPublicoBff;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
    }

    public function test_known_questions_use_contingency_when_python_is_disabled(): void
    {
        $asistente = app(AsistenteVirtualService::class);

        $precio = $asistente->procesarMensaje('Hola, ¿cuánto cuesta el curso?', 'session-precios');
        $evaluacion = $asistente->procesarMensaje('¿Cuándo es el examen del curso grabado?', 'session-evaluacion');
        $cableado = $asistente->procesarMensaje('Necesito cableado UTP', 'session-cableado');

        $this->assertNull($precio['intent']);
        $this->assertSame(AsistenteVirtualService::RESPUESTA_FALLBACK, $precio['respuesta']);
        $this->assertStringContainsString('+51 972 021 374', $precio['respuesta']);
        $this->assertNull($evaluacion['intent']);
        $this->assertNull($cableado['intent']);
        $this->assertDatabaseHas('chat_logs', ['intent_detectado' => null, 'mensaje_usuario' => '[contenido omitido por privacidad]']);
        Http::assertNothingSent();
    }

    public function test_rule_answers_are_available_before_seeding_and_without_an_api_key(): void
    {
        $answer = app(AsistenteVirtualService::class)->procesarMensaje('¿Dónde están ubicados?', 'session-unseeded');

        $this->assertNull($answer['intent']);
        $this->assertSame(AsistenteVirtualService::RESPUESTA_FALLBACK, $answer['respuesta']);
        Http::assertNothingSent();
    }

    public function test_complex_orientation_never_calls_openai_and_uses_safe_fallback(): void
    {
        $answer = app(AsistenteVirtualService::class)->procesarMensaje('Compara las modalidades de cursos para orientarme', 'session-openai');

        $this->assertNull($answer['intent']);
        $this->assertSame('respaldo', $answer['fuente']);
        $this->assertSame(AsistenteVirtualService::RESPUESTA_FALLBACK, $answer['respuesta']);
        Http::assertNothingSent();
    }

    public function test_openai_failure_returns_a_useful_fallback_instead_of_503(): void
    {
        $this->postChatPublico([
            'mensaje' => 'Compara las modalidades de cursos para orientarme',
            'session_id' => 'session-error',
        ])->assertOk()->assertJsonPath('respuesta', AsistenteVirtualService::RESPUESTA_FALLBACK);

        $this->assertDatabaseHas('chat_logs', [
            'mensaje_usuario' => '[contenido omitido por privacidad]',
            'respuesta_bot' => AsistenteVirtualService::RESPUESTA_FALLBACK,
        ]);
    }

    public function test_public_and_admin_chat_endpoints_work(): void
    {
        $this->postChatPublico(['mensaje' => 'humano', 'session_id' => 'public-session'])->assertOk();
        $this->seed(RolesAndPermissionsSeeder::class);
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        config(['horus-web.service_token' => 'token-de-servicio-del-bff-para-pruebas-0123456789']);
        $this->actingAs($admin)
            ->postJson('/api/panel/v1/compartido/asistente/mensaje', ['mensaje' => 'cursos disponibles', 'session_id' => 'admin-session'], ['X-Horus-Web-Token' => 'token-de-servicio-del-bff-para-pruebas-0123456789'])
            ->assertOk();
        $this->assertSame(2, ChatLog::count());
    }
}
