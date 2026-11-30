import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leerFicha, leerHorarios, leerListaDeCursos, separarAdvertencia, sonAlternativas } from '../chat-comparacion.ts';

// Formatos reales: catalog.py y chat_engine.py de Horus AI (catálogo de prueba, datos sintéticos).
const FICHA =
  'Comunicación: Se centra en cómo las personas intercambian información. Modalidad: presencial. Duración: 2 semanas. Horario: 2:00 p. m. a 5:00 p. m.. Certificación: Certificado digital.';
const curso = (titulo: string) => ({ tipo: 'curso', titulo });

test('ficha: separa título, resumen y datos, con o sin tarjeta', () => {
  for (const tarjetas of [undefined, [curso('Comunicación')]]) {
    const ficha = leerFicha(FICHA, tarjetas);
    assert.ok(ficha);
    assert.equal(ficha.titulo, 'Comunicación');
    assert.equal(ficha.resumen, 'Se centra en cómo las personas intercambian información.');
    assert.deepEqual(ficha.datos, [
      { etiqueta: 'Modalidad', valor: 'presencial' },
      { etiqueta: 'Duración', valor: '2 semanas' },
      { etiqueta: 'Horario', valor: '2:00 p. m. a 5:00 p. m.' },
      { etiqueta: 'Certificación', valor: 'Certificado digital' },
    ]);
  }
});

// Texto visto en producción (29/11/2026): Horus AI añade el temario al final de la ficha (chat_engine.py).
const CON_TEMARIO =
  'Matemática: Su enfoque y profundidad varían según el nivel educativo y la carrera o propósito del estudiante. Modalidad: virtual. Duración: 8 semanas. Horario: 2:00 p. m. a 6:00 p. m. Certificación: Certificado físico. Temario: Operaciones básicas, fracciones, proporciones, porcentajes y clasificación de números.';

test('ficha: el temario añadido al final se separa y se conserva completo', () => {
  const ficha = leerFicha(CON_TEMARIO, [curso('Matemática')]);
  assert.ok(ficha);
  assert.equal(ficha.temario, 'Operaciones básicas, fracciones, proporciones, porcentajes y clasificación de números.');
  assert.deepEqual(ficha.datos, [
    { etiqueta: 'Modalidad', valor: 'virtual' },
    { etiqueta: 'Duración', valor: '8 semanas' },
    { etiqueta: 'Horario', valor: '2:00 p. m. a 6:00 p. m.' },
    { etiqueta: 'Certificación', valor: 'Certificado físico' },
  ]);
  // Un temario con varias frases o con dos puntos sigue entero.
  const largo = leerFicha(`${CON_TEMARIO} Módulo 2: Álgebra. Práctica final.`, undefined);
  assert.equal(largo?.temario, 'Operaciones básicas, fracciones, proporciones, porcentajes y clasificación de números. Módulo 2: Álgebra. Práctica final.');
  assert.equal(leerFicha(FICHA, undefined)?.temario, null);
});

test('ficha: un temario sin los demás datos o una frase añadida antes de él devuelven null', () => {
  for (const texto of [
    'Matemática: Temario: operaciones básicas y fracciones.',
    'Matemática: Resumen. Modalidad: virtual. Temario: operaciones básicas.',
    CON_TEMARIO.replace('Certificado físico.', 'Certificado físico. Escribe a un asesor.'),
  ]) {
    assert.equal(leerFicha(texto, undefined), null, texto.slice(0, 60));
  }
});

test('ficha: un título con dos puntos se respeta cuando lo confirma la tarjeta', () => {
  const ficha = leerFicha('Excel: nivel 1: Hojas de cálculo. Modalidad: virtual. Duración: 4 semanas.', [curso('Excel: nivel 1')]);
  assert.equal(ficha?.titulo, 'Excel: nivel 1');
  assert.equal(ficha?.resumen, 'Hojas de cálculo.');
});

test('ficha: ante cualquier duda devuelve null', () => {
  const casos: [string, { tipo: string; titulo: string }[] | undefined][] = [
    // Dos líneas: puede ser una comparación o una ficha con una pregunta añadida.
    [`${FICHA}\n¿Quieres saber algo más?`, undefined],
    // Menos de dos datos.
    ['Comunicación: Se centra en la información. Modalidad: presencial.', undefined],
    // Una frase añadida después de un dato quedaría escondida dentro de él.
    [`${FICHA} Para consultar la matrícula, escribe a un asesor.`, undefined],
    // La tarjeta es de otro curso, o hay más de una.
    [FICHA, [curso('Matemática')]],
    [FICHA, [curso('Comunicación'), curso('Matemática')]],
    [FICHA, [{ tipo: 'servicio', titulo: 'Comunicación' }]],
    // Un dato repetido.
    [`${FICHA} Horario: otro.`, undefined],
    // Texto corriente con dos puntos.
    ['Ten en cuenta esto. Aviso: no hay datos. Modalidad: presencial. Duración: 2 semanas.', undefined],
    ['«Comunicación»: es presencial. Modalidad: presencial. Duración: 2 semanas.', undefined],
  ];
  for (const [texto, tarjetas] of casos) assert.equal(leerFicha(texto, tarjetas), null, texto.slice(0, 60));
});

const LISTA =
  'Cursos y capacitaciones vigentes: Ofimática para oficinas; Redes para principiantes; Comunicación. Pregúntame por cualquiera para ver su modalidad o requisitos.';

test('lista de cursos: un nombre por fila y la frase final intacta', () => {
  assert.deepEqual(leerListaDeCursos(LISTA), {
    titulos: ['Ofimática para oficinas', 'Redes para principiantes', 'Comunicación'],
    pie: 'Pregúntame por cualquiera para ver su modalidad o requisitos.',
  });
});

test('lista de cursos: otra frase, texto añadido o nombres repetidos devuelven null', () => {
  for (const texto of [
    'Cursos y capacitaciones vigentes: Matemática; Comunicación.',
    `${LISTA} Además hay novedades.`,
    `Hola. ${LISTA}`,
    LISTA.replace('Redes para principiantes', 'Comunicación'),
    'Otros cursos vigentes distintos a «Matemática»: A, B. Pregúntame por cualquiera para ver su horario o detalles.',
  ]) {
    assert.equal(leerListaDeCursos(texto), null, texto.slice(0, 60));
  }
});

const HORARIOS = [
  '«Ofimática»: inicia el 5 de diciembre de 2026; el horario es sábados de 9 a 12.',
  '«Redes»: inicia el 7 de diciembre de 2026.',
  '«Comunicación»: el horario es 2:00 p. m. a 5:00 p. m.; la fecha de inicio la confirma un asesor.',
  '«Matemática»: las fechas y horarios los confirma un asesor.',
].join('\n');

test('horarios: una fila por curso, sin completar lo que no se publicó', () => {
  assert.deepEqual(leerHorarios(HORARIOS), {
    antes: [],
    filas: [
      { titulo: 'Ofimática', datos: [{ etiqueta: 'Inicio', valor: '5 de diciembre de 2026' }, { etiqueta: 'Horario', valor: 'sábados de 9 a 12' }], nota: null },
      { titulo: 'Redes', datos: [{ etiqueta: 'Inicio', valor: '7 de diciembre de 2026' }], nota: null },
      { titulo: 'Comunicación', datos: [{ etiqueta: 'Horario', valor: '2:00 p. m. a 5:00 p. m.' }], nota: 'La fecha de inicio la confirma un asesor.' },
      { titulo: 'Matemática', datos: [], nota: 'Las fechas y horarios los confirma un asesor.' },
    ],
    despues: [],
  });
});

test('horarios: la introducción y el cierre se conservan como texto', () => {
  const r = leerHorarios(`Ninguno de los cursos vigentes coincide con ese horario. Horarios actuales:\n${HORARIOS}\nUn asesor puede confirmarlo.`);
  assert.deepEqual(r?.antes, ['Ninguno de los cursos vigentes coincide con ese horario. Horarios actuales:']);
  assert.deepEqual(r?.despues, ['Un asesor puede confirmarlo.']);
  assert.equal(r?.filas.length, 4);
});

test('horarios: una sola fila o líneas de otro tipo devuelven null', () => {
  const [primera, segunda] = HORARIOS.split('\n');
  for (const texto of [
    primera,
    `${primera}\nTexto en medio.\n${segunda}`,
    // Comparaciones de duración o modalidad: mezclan otras frases.
    `${HORARIOS}\n«Redes»: dura 4 semanas.`,
    '«Redes»: es presencial.\n«Ofimática»: es virtual.',
    `${primera}\n«Redes»: inicia el lunes; la sede la confirma un asesor.`,
  ]) {
    assert.equal(leerHorarios(texto), null, texto.slice(0, 60));
  }
});

test('pasos: la advertencia sobre datos personales pasa a una nota, sin perder palabras', () => {
  assert.deepEqual(separarAdvertencia('Envía tus datos de inscripción (no compartas tus datos personales ni tu documento de identidad en este chat): nuestro personal registra tu matrícula.'), {
    texto: 'Envía tus datos de inscripción: nuestro personal registra tu matrícula.',
    nota: 'No compartas tus datos personales ni tu documento de identidad en este chat.',
  });
  assert.deepEqual(separarAdvertencia('Realiza el pago (transferencia o Yape).'), { texto: 'Realiza el pago (transferencia o Yape).', nota: null });
});

test('alternativas: solo cuando todas las tarjetas traen la frase genérica', () => {
  const generica = { motivo: 'Alternativa vigente disponible en Horus Group.' };
  assert.equal(sonAlternativas([generica, generica]), true);
  assert.equal(sonAlternativas([generica, { motivo: 'Alternativa de modalidad virtual.' }]), false);
  assert.equal(sonAlternativas([generica, {}]), false);
  assert.equal(sonAlternativas([]), false);
  assert.equal(sonAlternativas(undefined), false);
});
