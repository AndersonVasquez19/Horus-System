<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Curso;
use App\Models\CursoPublicacion;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\LlamaCursosDelPanel;
use Tests\TestCase;

/**
 * «Publicado» en el panel debe significar lo mismo que en la web: la ficha se muestra HOY. El panel calcula
 * `visible_en_web` y `motivo_oculta` con las mismas condiciones del catálogo público, y las ficha guarda borradores.
 */
class CursoVisibilidadWebTest extends TestCase
{
    use LlamaCursosDelPanel;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertIsolatedTestDatabase();
        $this->travelTo(Carbon::parse('2026-10-28 12:00:00', 'America/Lima'));
        config(['catalogo-publico.enabled' => true]);
    }

    public function test_una_ficha_vigente_de_un_curso_activo_es_visible(): void
    {
        $curso = $this->cursoPublicado();

        $this->panelCursos('GET')->assertOk()
            ->assertJsonPath('data.0.publicado', true)
            ->assertJsonPath('data.0.visible_en_web', true)
            ->assertJsonPath('data.0.motivo_oculta', null);
        $this->fichaCursoPanel($curso)->assertOk()
            ->assertJsonPath('data.visibilidad.visible', true)
            ->assertJsonPath('data.visibilidad.motivo', null);
    }

    /** @return iterable<string, array{string, string}> */
    public static function motivos(): iterable
    {
        yield 'sin ficha' => ['sin_ficha', 'no_publicada'];
        yield 'retirada' => ['retirada', 'no_publicada'];
        yield 'curso inactivo' => ['inactivo', 'curso_inactivo'];
        yield 'vencida' => ['vencida', 'vencida'];
        yield 'programada' => ['programada', 'programada'];
        yield 'catálogo apagado' => ['catalogo_apagado', 'catalogo_apagado'];
        yield 'quien autorizó perdió el permiso' => ['autor_sin_permiso', 'autor_sin_permiso'];
        yield 'quien autorizó ya no existe' => ['autor_eliminado', 'autor_sin_permiso'];
    }

    #[DataProvider('motivos')]
    public function test_el_panel_explica_por_que_la_web_no_muestra_la_ficha(string $caso, string $motivo): void
    {
        $this->actingAs($this->adminUser());
        $curso = $this->curso();
        if ($caso !== 'sin_ficha') {
            $autor = User::factory()->create();
            $autor->assignRole('coordinador');
            $autor->givePermissionTo('cursos.publicar');
            $this->actingAs($autor)->publicarFichaCursoPanel($curso, $this->datos())->assertOk();
            $this->actingAs($this->adminUser());
        }
        match ($caso) {
            'retirada' => $this->retirarFichaCursoPanel($curso)->assertOk(),
            'inactivo' => $curso->update(['estado' => 'inactivo']),
            'vencida' => CursoPublicacion::query()->update(['vigente_hasta' => '2026-10-27']),
            'programada' => CursoPublicacion::query()->update(['vigente_desde' => '2026-10-29']),
            'catalogo_apagado' => config(['catalogo-publico.enabled' => false]),
            'autor_sin_permiso' => User::query()->whereKeyNot($this->adminUser()->id)->get()->each->revokePermissionTo('cursos.publicar'),
            'autor_eliminado' => CursoPublicacion::query()->update(['autorizado_por' => null]),
            default => null,
        };

        $fila = $this->panelCursos('GET')->assertOk()->json('data.0');
        $this->assertFalse($fila['visible_en_web']);
        $this->assertSame($motivo, $fila['motivo_oculta']);
        $this->fichaCursoPanel($curso)->assertOk()
            ->assertJsonPath('data.visibilidad.visible', false)
            ->assertJsonPath('data.visibilidad.motivo', $motivo);
    }

    public function test_un_curso_eliminado_figura_oculto_aunque_su_ficha_siga_publicada(): void
    {
        $curso = $this->cursoPublicado();
        $curso->delete();

        $this->fichaCursoPanel($curso)->assertOk()->assertJsonPath('data.visibilidad.motivo', 'curso_eliminado');
        $this->panelCursos('GET', '', ['eliminados' => '1'])->assertOk()
            ->assertJsonPath('data.0.publicado', true)
            ->assertJsonPath('data.0.visible_en_web', false)
            ->assertJsonPath('data.0.motivo_oculta', 'curso_eliminado');
    }

    public function test_el_filtro_publicado_cuenta_lo_que_la_web_muestra(): void
    {
        $visible = $this->cursoPublicado('VISIBLE');
        $vencido = $this->cursoPublicado('VENCIDO');
        CursoPublicacion::query()->where('curso_id', $vencido->id)->update(['vigente_hasta' => '2026-10-27']);
        $this->curso('SINFICHA');

        $codigos = fn (string $valor): array => collect($this->panelCursos('GET', '', ['publicado' => $valor])->assertOk()->json('data'))->pluck('codigo')->sort()->values()->all();

        $this->assertSame(['VISIBLE'], $codigos('1'));
        $this->assertSame(['SINFICHA', 'VENCIDO'], $codigos('0'));
        $this->assertSame($visible->codigo, 'VISIBLE');
    }

    public function test_con_el_catalogo_apagado_el_filtro_publicado_no_devuelve_nada(): void
    {
        $this->cursoPublicado();
        config(['catalogo-publico.enabled' => false]);

        $this->panelCursos('GET', '', ['publicado' => '1'])->assertOk()->assertJsonCount(0, 'data');
        $this->panelCursos('GET', '', ['publicado' => '0'])->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_guardar_como_borrador_no_publica_ni_exige_la_confirmacion(): void
    {
        $this->actingAs($this->adminUser());
        $curso = $this->curso();
        $datos = $this->datos();
        unset($datos['confirmacion_publica']);

        $this->publicarFichaCursoPanel($curso, [...$datos, 'publicar' => false])->assertOk()
            ->assertJsonPath('data.ficha.publicada', false)
            ->assertJsonPath('data.visibilidad.motivo', 'no_publicada');
        $this->assertFalse(CursoPublicacion::firstOrFail()->publicada);
        $this->assertDatabaseHas('audit_logs', ['action' => 'curso_publicacion_borrador', 'model_id' => $curso->id]);
        $this->assertDatabaseMissing('audit_logs', ['action' => 'curso_publicado', 'model_id' => $curso->id]);
    }

    public function test_publicar_sigue_exigiendo_la_confirmacion(): void
    {
        $this->actingAs($this->adminUser());
        $curso = $this->curso();
        $datos = $this->datos();
        unset($datos['confirmacion_publica']);

        $this->publicarFichaCursoPanel($curso, $datos)->assertUnprocessable()->assertJsonValidationErrors('confirmacion_publica');
        $this->publicarFichaCursoPanel($curso, [...$datos, 'publicar' => true])->assertUnprocessable()->assertJsonValidationErrors('confirmacion_publica');
        $this->assertDatabaseCount('curso_publicaciones', 0);
    }

    public function test_un_borrador_pasa_a_publicada_al_publicarlo_y_no_se_guarda_borrador_sobre_una_publicada(): void
    {
        $this->actingAs($this->adminUser());
        $curso = $this->curso();
        $this->publicarFichaCursoPanel($curso, [...$this->datos(), 'publicar' => false])->assertOk();

        $this->publicarFichaCursoPanel($curso, $this->datos())->assertOk()->assertJsonPath('data.ficha.publicada', true);
        $this->publicarFichaCursoPanel($curso, [...$this->datos(), 'publicar' => false])->assertUnprocessable()->assertJsonValidationErrors('publicar');
        $this->assertTrue(CursoPublicacion::firstOrFail()->publicada);
    }

    public function test_el_borrador_sobre_una_ficha_retirada_la_deja_retirada(): void
    {
        $curso = $this->cursoPublicado();
        $this->retirarFichaCursoPanel($curso)->assertOk();

        $this->publicarFichaCursoPanel($curso, [...$this->datos(), 'resumen' => 'Resumen corregido por el equipo', 'publicar' => false])->assertOk();

        $ficha = CursoPublicacion::firstOrFail();
        $this->assertFalse($ficha->publicada);
        $this->assertSame('Resumen corregido por el equipo', $ficha->resumen);
    }

    private function curso(string $codigo = 'CURSO-VIS'): Curso
    {
        return Curso::create([
            'codigo' => $codigo, 'nombre' => 'Curso de visibilidad', 'descripcion' => 'Descripción administrativa',
            'categoria' => 'tecnologia', 'duracion_horas' => 20, 'precio' => 100, 'modalidad' => 'presencial',
            'horario' => 'Lunes', 'cupos_maximos' => 10, 'cupos_disponibles' => 10, 'estado' => 'activo',
        ]);
    }

    private function cursoPublicado(string $codigo = 'CURSO-VIS'): Curso
    {
        $curso = $this->curso($codigo);
        $this->actingAs($this->adminUser())->publicarFichaCursoPanel($curso, $this->datos())->assertOk();

        return $curso;
    }

    /** @return array<string, mixed> */
    private function datos(): array
    {
        return ['titulo' => 'Python inicial', 'resumen' => 'Resumen autorizado', 'modalidad' => 'virtual', 'horario' => null, 'inscripcion' => null,
            'vigente_desde' => '2026-10-28', 'vigente_hasta' => '2026-11-28', 'confirmacion_publica' => '1'];
    }
}
