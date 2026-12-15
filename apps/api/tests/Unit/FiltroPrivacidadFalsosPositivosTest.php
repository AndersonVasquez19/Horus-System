<?php

use App\Support\FiltroPrivacidadChat;

// Auditoría del 13/12/2026: preguntas legítimas que el filtro bloqueaba. Cada grupo va con su contraparte, que
// contiene un dato real y debe seguir bloqueada: la excepción nunca alcanza al dato.

it('deja pasar la pregunta legítima', function (string $mensaje) {
    expect((new FiltroPrivacidadChat)->motivoBloqueo($mensaje))->toBeNull();
})->with([
    'graciasss',
    'aseptan tarjeta',
    'necesito factura con ruc de mi empresa, se puede?',
    'Antes de depositar quiero asegurarme de que son una empresa formal, me pueden pasar su número de RUC',
    'como pido la devolucion de mi pago',
    'Cuál es el plazo para pedir la devolución de mi pago si me arrepiento de la inscripción',
    'Tuve un mal trato en la atención y quiero dejar constancia, dónde puedo poner mi reclamo',
    'Las clases virtuales son en vivo con el profesor o son videos que uno mira cuando quiere',
    'Mi hermano es economista y quería saber si trabajan con el colegio de economistas',
]);

it('sigue bloqueando el dato real', function (string $mensaje) {
    expect((new FiltroPrivacidadChat)->motivoBloqueo($mensaje))->not->toBeNull();
})->with([
    'graciasss Juan Pérez',
    'aseptan tarjeta 4557880012345678',
    'necesito factura con ruc de mi empresa 20601234567',
    'necesito factura con ruc de mi empresa: veinte sesenta',
    'necesito factura con ruc de mi hermano',
    'me pueden pasar el número de RUC de mi mamá',
    'como pido la devolucion de mi pago de la operación 00123456',
    'mi reclamo es el 2026-00045, como va',
    'dónde puedo poner mi reclamo, soy Juan Pérez Quispe',
    'Las clases son con el profesor o es Juan Pérez quien dicta',
    'Mi hermano es Carlos Mendoza',
    'Mi hermano es economista Carlos Mendoza',
    'Mi hermano es Bautista',
]);

// Batería de 800 preguntas (13/12/2026): frases sueltas que se tomaban por nombres. Solo pasan como mensaje completo.
it('deja pasar la frase suelta', function (string $mensaje) {
    expect((new FiltroPrivacidadChat)->motivoBloqueo($mensaje))->toBeNull();
})->with(['apuntame', 'Apúntame', 'repiteme porfa', 'aya gracias', 'asdasd', 'asesoran monografias', 'numero de cuenta']);

it('sigue bloqueando la frase suelta acompañada de un dato', function (string $mensaje) {
    expect((new FiltroPrivacidadChat)->motivoBloqueo($mensaje))->not->toBeNull();
})->with(['apuntame soy Juan Pérez Quispe', 'aya gracias María Mendoza', 'numero de cuenta 19112345678012']);
