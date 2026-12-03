import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  aplicarFiltroEntrada,
  esCodigo2faValido,
  esCodigoTotpValido,
  esCorreoValido,
  esFechaCalendarioValida,
  esNombreRol,
  esSoloLetras,
  esTelefonoPeruValido,
  esTextoSeguro,
  normalizarTelefonoPeru,
  validarArchivoXlsx,
  validarClavePolitica,
} from '../validacion.ts';
import { crearEsquemaUsuario, esquemaCurso, esquemaEstudiante, esquemaRol } from '../esquemas.ts';

test('filtros de entrada bloquean caracteres indebidos', () => {
  assert.equal(aplicarFiltroEntrada('12a3b4-56', 'digitos'), '123456');
  assert.equal(aplicarFiltroEntrada('María 123 O\'Connor <>', 'letras'), "María  O'Connor ");
  assert.equal(aplicarFiltroEntrada('coordinador_2<>', 'rol'), 'coordinador_');
  assert.equal(aplicarFiltroEntrada('125,456abc', 'decimal'), '125.45');
  assert.equal(aplicarFiltroEntrada('-50,5x', 'decimal_signo'), '-50.5');
  assert.equal(aplicarFiltroEntrada('CUR 01@#', 'codigo'), 'CUR01');
  assert.equal(aplicarFiltroEntrada('ABCD-1234!@#', 'codigo_2fa'), 'ABCD-1234');
  assert.equal(aplicarFiltroEntrada('+51 987-abc-654', 'telefono_peru'), '+51 987--654');
});

test('validadores puros de nombres, roles, correos y teléfonos', () => {
  assert.equal(esSoloLetras("María José O'Connor"), true);
  assert.equal(esSoloLetras('Juan 2'), false);
  assert.equal(esSoloLetras('---'), false);
  assert.equal(esSoloLetras('...'), false);

  assert.equal(esNombreRol('coordinador_academico'), true);
  assert.equal(esNombreRol('Asistente-General'), true);
  assert.equal(esNombreRol('rol123'), false);
  assert.equal(esNombreRol('<script>'), false);

  assert.equal(esCorreoValido('ana@horus.pe'), true);
  assert.equal(esCorreoValido('a@b'), false);
  assert.equal(esCorreoValido('a@b.c'), false);

  assert.equal(normalizarTelefonoPeru('+51 987-654-321'), '987654321');
  assert.equal(esTelefonoPeruValido('+51 987 654 321'), true);
  assert.equal(esTelefonoPeruValido('---------'), false);
  assert.equal(esTelefonoPeruValido('812345678'), false);
});

test('fechas calendario, contraseñas, texto seguro, 2FA y xlsx', () => {
  assert.equal(esFechaCalendarioValida('2000-02-29'), true);
  assert.equal(esFechaCalendarioValida('2000-02-31'), false);
  assert.equal(esFechaCalendarioValida('2001-02-29'), false);

  assert.equal(validarClavePolitica('Abcdef1234'), null);
  assert.notEqual(validarClavePolitica('abcdefghij'), null);
  assert.notEqual(validarClavePolitica('ABCDEFGHIJ'), null);
  assert.notEqual(validarClavePolitica('Abcdefghij'), null);
  assert.notEqual(validarClavePolitica('Abc1'), null);

  assert.equal(esTextoSeguro('Hola mundo'), true);
  assert.equal(esTextoSeguro('Hola <script>'), false);
  assert.equal(esTextoSeguro('Línea 1\nLínea 2', true), true);
  assert.equal(esTextoSeguro('Línea 1\nLínea 2', false), false);

  assert.equal(esCodigoTotpValido('123456'), true);
  assert.equal(esCodigoTotpValido('12345a'), false);
  assert.equal(esCodigo2faValido('ABCD-1234'), true);
  assert.equal(esCodigo2faValido('ABCD 1234'), false);

  assert.equal(validarArchivoXlsx({ name: 'lista.xlsx', size: 1024 }), null);
  assert.notEqual(validarArchivoXlsx({ name: 'lista.csv', size: 1024 }), null);
  assert.notEqual(validarArchivoXlsx({ name: 'lista.xlsx', size: 2 * 1024 * 1024 }), null);
});

test('esquemas Zod rechazan datos mal tipados', () => {
  const estInvalido = esquemaEstudiante.safeParse({
    dni: '12345678',
    nombres: '---',
    apellidos: 'Pérez 2',
    email: 'a@b',
    telefono: '987654321',
    fecha_nacimiento: '2000-02-31',
    direccion: '',
    estado: 'activo',
  });
  assert.equal(estInvalido.success, false);

  const usrInvalido = crearEsquemaUsuario(false).safeParse({
    name: 'Admin 1',
    email: 'admin@horus.pe',
    password: 'solominusculas',
    password_confirmation: 'solominusculas',
    temporal: false,
    roles: [],
  });
  assert.equal(usrInvalido.success, false);

  const rolInvalido = esquemaRol.safeParse({ name: 'rol_1', permissions: [] });
  assert.equal(rolInvalido.success, false);

  const cursoInvalido = esquemaCurso.safeParse({
    codigo: 'CUR-1',
    nombre: 'Excel Avanzado',
    descripcion: 'Corta',
    categoria: 'tecnologia',
    modalidad: 'virtual',
    estado: 'activo',
    horario: 'Lunes 7pm',
    duracion_horas: '2500',
    precio: '150,50',
    cupos_maximos: '10',
  });
  assert.equal(cursoInvalido.success, false);
});
