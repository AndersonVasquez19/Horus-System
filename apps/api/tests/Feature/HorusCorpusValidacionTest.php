<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Services\HorusAdvisorClient;
use PHPUnit\Framework\Attributes\DataProvider;
use ReflectionMethod;
use Tests\TestCase;

/**
 * Corpus compartido con Horus AI (`packages/contracts/horus-ai/validacion-salida.json`): la compuerta completa de
 * Laravel debe decidir lo mismo que el validador de Python (apps/ai/tests/test_corpus_validacion.py). Así Python no
 * entrega redacciones que Laravel vaya a descartar.
 */
class HorusCorpusValidacionTest extends TestCase
{
    private static function corpus(): array
    {
        $ruta = dirname(__DIR__, 4).'/packages/contracts/horus-ai/validacion-salida.json';

        return json_decode((string) file_get_contents($ruta), true, 16, JSON_THROW_ON_ERROR);
    }

    public static function textos(): iterable
    {
        foreach (self::corpus()['casos'] as $caso) {
            yield $caso['id'] => [$caso['texto'], $caso['fuentes'], $caso['aceptar']];
        }
    }

    public static function abstenciones(): iterable
    {
        foreach (self::corpus()['abstencion'] as $caso) {
            yield $caso['intent'] => [$caso['intent'], $caso['aceptar']];
        }
    }

    #[DataProvider('textos')]
    public function test_la_compuerta_decide_lo_mismo_que_python(string $texto, array $fuentes, bool $aceptar): void
    {
        $this->assertSame($aceptar, $this->compuerta($this->respuesta($texto, $fuentes)));
    }

    #[DataProvider('abstenciones')]
    public function test_la_abstencion_solo_admite_ciertas_intenciones(string $intent, bool $aceptar): void
    {
        $fuera = $intent === 'out_of_scope';
        $respuesta = array_merge($this->respuesta('Por ahora no tengo ese dato.', $fuera ? [] : ['faq_comprobantes']), [
            'intent' => $intent, 'abstained' => true, 'match_level' => $fuera ? 'ninguna' : 'media',
        ]);

        $this->assertSame($aceptar, $this->compuerta($respuesta));
    }

    public static function direccionOficial(): iterable
    {
        yield 'con guion' => ['Nuestra única sede física está en Jr. Silva Santisteban 1170 - Barrio San Sebastián, Cajamarca, Perú.'];
        yield 'con coma' => ['Nuestra sede está en el Jr. Silva Santisteban 1170, Barrio San Sebastián, Cajamarca.'];
        yield 'jirón y número con N.°' => ['La sede queda en el Jirón Silva Santisteban N.° 1170, en Cajamarca.'];
        yield 'sin barrio' => ['Visítanos en Jr. Silva Santisteban 1170.'];
    }

    public static function otrasDirecciones(): iterable
    {
        yield 'otro número en la misma calle' => ['La persona está en Jr. Silva Santisteban 999.'];
        yield 'número que empieza igual' => ['La persona está en Jr. Silva Santisteban 11705.'];
        yield 'otra calle' => ['La persona está en Jr. Amalia Puga 450.'];
        yield 'otra calle en el mismo barrio' => ['La persona está en Av. Atahualpa 1050, Barrio San Sebastián.'];
        yield 'la oficial junto a otra' => ['La sede es Jr. Silva Santisteban 1170 y la persona está en Jr. Amalia Puga 450.'];
        yield 'la oficial con un interior' => ['La persona está en Jr. Silva Santisteban 1170 interior 5.'];
    }

    #[DataProvider('direccionOficial')]
    public function test_la_direccion_oficial_de_la_sede_no_es_un_dato_personal(string $texto): void
    {
        $this->assertTrue($this->compuerta($this->respuesta($texto, ['ubicacion_sede'])));
    }

    #[DataProvider('otrasDirecciones')]
    public function test_cualquier_otra_direccion_sigue_bloqueada(string $texto): void
    {
        $this->assertFalse($this->compuerta($this->respuesta($texto, ['ubicacion_sede'])));
    }

    private function compuerta(array $respuesta): bool
    {
        $metodo = new ReflectionMethod(HorusAdvisorClient::class, 'respuestaValida');

        return (bool) $metodo->invoke(new HorusAdvisorClient, $respuesta);
    }

    /** @param list<string> $fuentes */
    private function respuesta(string $texto, array $fuentes): array
    {
        $conocimiento = json_decode((string) file_get_contents((string) config('horus-knowledge.path')), true);
        $porId = array_column($conocimiento['records'], null, 'id');

        return [
            'answer' => $texto, 'intent' => 'faq', 'match_level' => 'media', 'needs_clarification' => false,
            'clarification_question' => null, 'abstained' => false, 'mode' => 'lexical', 'recommendations' => [],
            'sources' => array_map(static fn (string $id): array => [
                'id' => $id, 'title' => $porId[$id]['title'], 'url_path' => $porId[$id]['source']['url_path'] ?? null,
            ], $fuentes),
        ];
    }
}
