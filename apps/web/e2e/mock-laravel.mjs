/**
 * Laravel FALSO para las pruebas e2e del panel. No es el backend: responde, con datos fijos, lo mínimo que `apps/web`
 * necesita para pintar las pantallas y probar la interfaz (diálogos, menús, formularios, accesibilidad).
 *
 * Qué NO prueba: las reglas de negocio, la autorización real ni la integración con Laravel. Eso se comprueba contra el
 * backend verdadero. Node puro, sin dependencias.
 *
 * Contrato que imita (`apps/web/src/lib/panel/laravel.ts`): `GET|POST ${HORUS_API_URL}/api/panel/v1/<ruta>` con la
 * cabecera `X-Horus-Web-Token` y la cookie `laravel-session`.
 *
 * Extras para las pruebas: `GET /__peticiones` devuelve lo que llegó; `DELETE /__peticiones` lo vacía.
 */
import http from 'node:http';

const PUERTO = Number(process.env.MOCK_LARAVEL_PORT ?? 4010);
const COOKIE_SESION = process.env.HORUS_SESSION_COOKIE?.trim() || 'laravel-session';
const VALOR_SESION = 'sesion-de-prueba';

const PERMISOS = [
  'aprobaciones.gestionar', 'aprobaciones.ver', 'asistente.ver', 'auditoria.exportar', 'auditoria.ver',
  'certificados.anular', 'certificados.emitir', 'certificados.ver', 'convocatorias.cerrar',
  'convocatorias.crear', 'convocatorias.editar', 'convocatorias.ver', 'cursos.crear', 'cursos.editar', 'cursos.eliminar',
  'cursos.publicar', 'cursos.restaurar', 'cursos.ver', 'estudiantes.crear', 'estudiantes.editar', 'estudiantes.eliminar',
  'estudiantes.restaurar', 'estudiantes.ver', 'matriculas.anular', 'matriculas.crear', 'matriculas.editar',
  'matriculas.eliminar', 'matriculas.exportar', 'matriculas.exportar-listas', 'matriculas.restaurar', 'matriculas.ver', 'pagos.confirmar',
  'pagos.planificar', 'pagos.registrar', 'pagos.reversar', 'pagos.ver', 'reclamaciones.gestionar',
  'reclamaciones.responder', 'reclamaciones.ver', 'reportes.ver', 'reportes.exportar.excel', 'reportes.exportar.pdf', 'respaldo.exportar', 'respaldo.ver', 'roles.crear',
  'roles.editar', 'roles.eliminar', 'roles.ver',
  'usuarios.asignar-roles', 'usuarios.crear', 'usuarios.editar', 'usuarios.eliminar', 'usuarios.ver',
];

const SESION = {
  usuario: { id: 1, nombre: 'Administrador de prueba', email: 'admin@horus.test' },
  roles: ['admin'],
  permisos: PERMISOS,
  paneles: { academico: true },
  debe_cambiar_clave: false,
  two_factor_habilitado: false,
  csrf_token: 'csrf-de-prueba',
  expira_en: null,
};

const AHORA = '2026-11-20T15:00:00-05:00';

const NOMBRES = ['Ana', 'Luis', 'María', 'Carlos', 'Rosa', 'Jorge', 'Elena', 'Pedro', 'Lucía', 'Miguel'];
const APELLIDOS = ['Quispe Rojas', 'Torres Díaz', 'Vásquez León', 'Cruzado Paz', 'Mendoza Silva'];

const ESTUDIANTES = Array.from({ length: 25 }, (_, i) => ({
  id: i + 1,
  dni: String(70000001 + i),
  nombres: NOMBRES[i % NOMBRES.length],
  // Combinación nombre + apellido única en las 25 filas (los 10 nombres se repiten cada 10, el apellido se desfasa).
  apellidos: APELLIDOS[(i + Math.floor(i / 5)) % APELLIDOS.length],
  email: i % 4 === 0 ? null : `estudiante${i + 1}@ejemplo.test`,
  telefono: i % 3 === 0 ? null : `98765${String(4000 + i)}`,
  estado: i % 7 === 6 ? 'inactivo' : 'activo',
  eliminado: false,
  creado_en: AHORA,
}));

const CURSOS = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1,
  codigo: `CUR-${String(i + 1).padStart(3, '0')}`,
  nombre: `Curso de prueba ${i + 1}`,
  categoria: 'tecnologia',
  modalidad: i % 2 === 0 ? 'presencial' : 'virtual',
  duracion_horas: 40 + i,
  precio: (250 + i * 10).toFixed(2),
  estado: 'activo',
  cupos_maximos: 10,
  cupos_disponibles: 10 - (i % 4),
  publicado: i % 3 === 0,
  visible_en_web: i % 3 === 0,
  motivo_oculta: i % 3 === 0 ? null : 'no_publicada',
  enlace_grupo_whatsapp: null,
  eliminado: false,
  creado_en: AHORA,
}));

const FICHA_BASE = {
  titulo: 'Curso de prueba 1', resumen: 'Descripción pública guardada en la ficha.', imagen_url: null, modalidad: 'semipresencial',
  horario: '1:00 p. m. a 6:00 p. m.', duracion: '8 semanas', fecha_inicio: null, certificacion: 'Certificado físico', temario: 'Tema uno\nTema dos',
  inscripcion: null, vigente_desde: '2026-01-01', vigente_hasta: '2035-12-31', publicada: true, autorizado_en: AHORA,
};

/** La fila 1 (pendiente) tiene 4 acciones en su menú ⋯; la 2 (anulada), 3. */
const MATRICULAS = [
  [1, 'Ana Quispe Rojas', 'pendiente'],
  [2, 'Luis Torres Díaz', 'anulada'],
].map(([id, nombre, estado]) => ({
  id,
  estudiante: { id, dni: String(70000000 + id), nombre, email: null, telefono: null, eliminado: false },
  curso: { id: 1, codigo: 'CUR-001', nombre: 'Curso de prueba 1', enlace_grupo_whatsapp: null, eliminado: false },
  convocatoria: null,
  estado,
  etiqueta: null,
  estado_cobro: 'sin_obligacion',
  obligacion_identificador: null,
  saldo_cobro: null,
  fecha: '2026-11-19',
  monto_pagado: '0.00',
  eliminado: false,
}));

/** Certificados del listado: uno emitido con convocatoria y correo, uno anulado, uno con excepción y sin convocatoria. */
const CERTIFICADO = (n, extra) => ({
  identificador: `cccccccc-cccc-4ccc-8ccc-00000000000${n}`, codigo: `HORUS-2026-000${n}`, estado: 'emitido', estado_etiqueta: 'Emitido',
  matricula_id: n, estudiante: { id: n, dni: `7000000${n}`, nombre: 'Ana Quispe Rojas' },
  curso: { id: 1, codigo: 'CUR-001', nombre: 'Curso de prueba 1', duracion_horas: 120 },
  edicion: { identificador: '11111111-1111-4111-8111-111111111111', codigo: 'CNV-2026-0001', nombre: null },
  porcentaje_asistencia: null, nota_final: null, emitido_en: '2026-11-28', emitido_por: 'Administrador de prueba',
  motivo_excepcion: null, anulado_en: null, anulado_por: null, motivo_anulacion: null, correo_enviado_en: null, correo_error: null, ...extra,
});
const CERTIFICADOS = [
  CERTIFICADO(1, { correo_enviado_en: '2026-11-29' }),
  CERTIFICADO(2, { estado: 'anulado', estado_etiqueta: 'Anulado', anulado_en: '2026-11-30', motivo_anulacion: 'Error en el nombre del estudiante.' }),
  CERTIFICADO(3, { edicion: null, motivo_excepcion: 'Pago verificado en caja.' }),
];

const peticiones = [];

function enviar(res, estado, cuerpo) {
  const texto = JSON.stringify(cuerpo);
  res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(texto) });
  res.end(texto);
}

/** Pagina y filtra como lo hace `Listado::paginar`: `per_page` de 1 a 100 (20 por omisión) y `page`. */
const USUARIOS = [
  { id: 1, nombre: 'Administrador de prueba', email: 'admin@horus.test', roles: ['admin'], suspendido: false, two_factor_habilitado: true, eliminado: false, creado_en: '2026-01-10T15:00:00Z' },
  { id: 2, nombre: 'Coordinadora Ficticia', email: 'coordinadora@horus.test', roles: ['coordinador'], suspendido: false, debe_cambiar_clave: true, eliminado: false, creado_en: '2026-03-02T15:00:00Z' },
  { id: 3, nombre: 'Secretaria Suspendida', email: 'secretaria@horus.test', roles: ['secretaria'], suspendido: true, eliminado: false, creado_en: '2026-05-20T15:00:00Z' },
  { id: 4, nombre: 'Cuenta Retirada', email: 'retirada@horus.test', roles: [], suspendido: false, eliminado: true, creado_en: '2026-02-14T15:00:00Z' },
];

const ROLES = [
  { id: 1, nombre: 'admin', tipo: 'principal', usuarios: 1, permisos: ['usuarios.ver', 'usuarios.editar', 'roles.ver', 'roles.editar', 'matriculas.ver'] },
  { id: 2, nombre: 'coordinador', tipo: 'base', usuarios: 1, permisos: ['matriculas.ver', 'cursos.ver'] },
  { id: 3, nombre: 'caja', tipo: 'personalizado', usuarios: 0, permisos: ['pagos.ver', 'pagos.registrar'] },
];

const AUDITORIA = [
  { id: 2, fecha: '2026-12-03T15:10:00Z', fecha_local: '03/12/2026 10:10:00', usuario: { nombre: 'Administrador de prueba', email: 'admin@horus.test' }, accion: 'updated', modelo: 'App\\Models\\Matricula', modelo_id: 1, ip: '127.0.0.1', cambios: null, accion_etiqueta: 'Editó', modelo_etiqueta: 'Matrícula', resumen: ['Estado: pendiente → pagada'] },
  { id: 1, fecha: '2026-12-03T14:00:00Z', fecha_local: '03/12/2026 09:00:00', usuario: null, accion: 'login_failed', modelo: null, modelo_id: null, ip: '127.0.0.2', cambios: null, accion_etiqueta: 'Acceso fallido', modelo_etiqueta: null, resumen: [] },
];

const NOTIFICACIONES = [
  { id: 1, titulo: 'Nueva matrícula registrada', mensaje: 'Ana Quispe Rojas se matriculó en Curso de prueba 1.', tipo: 'success', tipo_etiqueta: 'Éxito', fecha: '2026-12-03T15:00:00Z', fecha_local: '03/12/2026 10:00', vinculo: '/admin/academico/matriculas/1', enlace_texto: 'Ver matrícula', leida: false },
  { id: 2, titulo: 'Cuota por vencer', mensaje: null, tipo: 'recordatorio_cuota', tipo_etiqueta: 'Recordatorio de cuota', fecha: '2026-12-02T15:00:00Z', fecha_local: '02/12/2026 10:00', vinculo: null, leida: true },
];

const APROBACIONES = [
  { id: 1, titulo: 'Compra de tóner', tipo: 'compra', estado: 'pendiente', descripcion: 'Dos cartuchos para la impresora de secretaría.', comentario: null, referencia: 'MAT-1', rol_autorizado: 'admin', solicitante: { id: 2, nombre: 'Coordinadora Ficticia' }, aprobador: null, creada_local: '02/12/2026 09:00', actualizada_local: '02/12/2026 09:00', es_propia: false, puede_editar: true, puede_resolver: true, puede_reabrir: false, puede_eliminar: true, historial: [{ accion: 'aprobacion_creada', usuario: 'Coordinadora Ficticia', fecha_local: '02/12/2026 09:00', estado_anterior: null, estado_nuevo: 'pendiente', motivo: null, comentario: null }] },
  { id: 2, titulo: 'Cambio de aula', tipo: 'operativo', estado: 'rechazado', descripcion: null, comentario: 'No hay aulas libres ese día.', referencia: null, rol_autorizado: 'coordinador', solicitante: { id: 1, nombre: 'Administrador de prueba' }, aprobador: { id: 2, nombre: 'Coordinadora Ficticia' }, creada_local: '01/12/2026 09:00', actualizada_local: '01/12/2026 12:00', es_propia: true, puede_editar: false, puede_resolver: false, puede_reabrir: true, puede_eliminar: false, historial: [] },
];

/** Fecha AAAA-MM-DD a `dias` de hoy (Lima no importa aquí: basta con que el semáforo tenga casos fijos). */
const enDias = (dias) => new Date(Date.now() + dias * 86_400_000).toISOString().slice(0, 10);
const RECLAMACION_UUID = '00000000-0000-4000-8000-000000000001';
const RECLAMACIONES = [
  { id: RECLAMACION_UUID, numero: '2026-000001', tipo: 'reclamo', estado: 'abierto', consumidor: 'Consumidor Ficticio', responsable: null, recibida_local: '01/12/2026 09:00', fecha_limite: enDias(2), plazo_suspendido: false },
  { id: '00000000-0000-4000-8000-000000000002', numero: '2026-000002', tipo: 'queja', estado: 'respondido', consumidor: 'Otra Persona', responsable: 'Coordinadora Ficticia', recibida_local: '20/11/2026 11:00', fecha_limite: enDias(-5), plazo_suspendido: false },
];
const EXPEDIENTE = {
  id: RECLAMACION_UUID, numero: '2026-000001', tipo: 'reclamo', estado: 'abierto', canal: 'web', numero_hoja_respaldo: null, canal_respuesta: 'correo',
  recibida_local: '01/12/2026 09:00', fecha_limite: enDias(2), suspension_desde: null, suspension_hasta: null, respondida_local: null, respuesta: null, responsable: null,
  consumidor: { nombres: 'Consumidor', apellidos: 'Ficticio', tipo_documento: 'dni', numero_documento: '00000000', domicilio: 'Calle Sintética 123', telefono: '900000001', email: 'consumidor@example.test', es_menor: false, representante: null },
  bien: { tipo: 'Servicio', descripcion: 'Curso de prueba 1', monto: '150.00' },
  detalle: 'El aula no estaba disponible en la fecha programada.', pedido: 'Reprogramar la clase.',
  historial: [{ evento: 'recibida', etiqueta: 'Hoja recibida', fecha_local: '01/12/2026 09:00', actor: 'Libro virtual', transicion: null, detalles: [], nota: null }],
  envios: [{ id: 7, tipo: 'Copia de la hoja', canal: 'Correo', destinatario: 'c***@example.test', fecha_local: '01/12/2026 09:01', fecha_es_de_envio: false, estado: 'fallido', estado_etiqueta: 'Fallido', intentos: 2, error_codigo: 'rebote', constancia: null, reintentable: true }],
};
const META_EXPEDIENTE = {
  aviso_plazo: 'por_vencer', propuesta_vencida: false, correo_activo: false, responsables: [{ id: 2, name: 'Coordinadora Ficticia' }], puede_gestionar: true, puede_responder: true,
  estudiante_relacionado: null, operaciones: ['responsable', 'tipo', 'nota', 'respuesta', 'propuesta'], canales_respuesta: ['correo', 'carta'], respuesta_correo: null,
};

function listado(filas, consulta, camposBusqueda) {
  const porPagina = Math.min(100, Math.max(1, Number.parseInt(consulta.get('per_page') ?? '', 10) || 20));
  const busqueda = (consulta.get('busqueda') ?? '').trim().toLowerCase();
  const filtradas = busqueda === ''
    ? filas
    : filas.filter((fila) => camposBusqueda.some((campo) => String(fila[campo] ?? '').toLowerCase().includes(busqueda)));
  const paginas = Math.max(1, Math.ceil(filtradas.length / porPagina));
  const pagina = Math.min(paginas, Math.max(1, Number.parseInt(consulta.get('page') ?? '', 10) || 1));
  const filtros = {};
  if (busqueda !== '') filtros.busqueda = consulta.get('busqueda');
  return {
    data: filtradas.slice((pagina - 1) * porPagina, pagina * porPagina),
    meta: { pagina, por_pagina: porPagina, total: filtradas.length, paginas, orden: consulta.get('sort') ?? '', filtros },
  };
}

const RESUMEN = {
  indicadores: {
    estudiantes_activos: 21, cursos_activos: 12, cupos_disponibles: 85, cupos_maximos: 120,
    matriculas_mes: 9, matriculas_pendientes: 3, matriculas_mes_anterior: 6, ingresos_mes: '1850.00',
  },
  bloques: {
    matriculas_por_mes: [
      { periodo: '2026-09', etiqueta: 'Sep', total: 4 }, { periodo: '2026-10', etiqueta: 'Oct', total: 6 },
      { periodo: '2026-11', etiqueta: 'Nov', total: 9 },
    ],
    ultimas_matriculas: [
      { id: 1, estudiante: 'Ana Quispe Rojas', curso: 'Curso de prueba 1', estado: 'pendiente', fecha: '2026-11-19' },
      { id: 2, estudiante: 'Luis Torres Díaz', curso: 'Curso de prueba 2', estado: 'pagada', fecha: '2026-11-18' },
    ],
  },
  // Laravel sigue enviando los plazos del libro: el panel los oculta (`RECLAMACIONES_EN_PANEL`).
  acciones: { pagos_por_confirmar: { cantidad: 2, monto: '300.00' }, reclamaciones: { vencidas: 1, vencen_hoy: 0, por_vencer: 0 } },
  negocio: { cobrado_mes: '1850.00', saldo_por_cobrar: '640.00' },
  seguimiento: { aprobaciones_pendientes: 2, notificaciones_sin_leer: 3 },
  // Misma forma que `ResumenAcademico` (cupos de convocatorias abiertas o en curso y cuotas vencidas).
  academico: {
    cupos: [
      { identificador: 'C-0001', codigo: 'C-0001', curso: 'Curso de prueba 1', maximo: 10, ocupados: 3, libres: 7 },
      { identificador: 'C-0002', codigo: 'C-0002', curso: 'Curso de prueba 2', maximo: 8, ocupados: 7, libres: 1 },
      { identificador: 'C-0003', codigo: 'C-0003', curso: 'Curso de prueba 3', maximo: 6, ocupados: 6, libres: 0 },
    ],
  },
  salud_grupo: {
    cuotas_vencidas: [
      { obligacion: 'OBL-1', matricula_id: 1, estudiante: 'Ana Quispe Rojas', telefono: '987654001', concepto: 'Curso de prueba 1 · cuota 2', vence: '2026-11-15', saldo: '150.00' },
    ],
  },
};

const MENSAJE_LARGO = `Mensaje muy largo del historial. ${'Quisiera saber más detalles sobre el curso, los horarios y las modalidades disponibles. '.repeat(5)}Fin del mensaje largo.`;

const METRICAS_ASISTENTE = {
  dias: 30, consultas: 97, conversaciones: 32, respondidas: 87, contingencia: 10, sin_origen: 0, con_tema: 41, sin_dato: 3,
  etapas: { interesado: 18, matricula: 6, contacto: 2, reclamos: 1, whatsapp: 3 },
  temas: [
    { nombre: 'training_info', total: 24 }, { nombre: 'enrollment_request', total: 11 },
    { nombre: 'cortesia', total: 6 }, { nombre: 'unavailable_info', total: 3 },
  ],
  por_dia: ['19/11', '20/11', '21/11', '22/11', '23/11', '24/11', '25/11'].map((etiqueta, i) => ({ etiqueta, total: [4, 7, 15, 11, 3, 0, 22][i] })),
  votos: { utiles: 9, no_utiles: 1 }, separa_canal: true,
};

const intercambio = (id, tema, respuesta, extra = {}) => ({
  id, hora_local: '25/11 08:3' + (id % 10), tema, respuesta, privacidad: false, contingencia: false, voto: null, ...extra,
});

const CONVERSACIONES_ASISTENTE = [
  {
    clave: 3, visitante: '7F3A', probador: false, ultima_local: '25/11/2026 08:33', total: 2,
    temas: ['training_info', 'followup_attribute'], utiles: 1, no_utiles: 0,
    etapas: ['whatsapp', 'matricula'], contingencia: false, vista_previa: 'Para matricularte sigue estos pasos: 1. Elige el curso vigente de tu interés en nuestra web. 2. Escríbenos por WhatsApp para confirmar vacante…',
    intercambios: [
      intercambio(1, 'training_info', 'Cursos y capacitaciones vigentes: Comunicacion; Matemática; Ciencias Sociales.', { voto: 'up' }),
      intercambio(2, 'followup_attribute', MENSAJE_LARGO),
      intercambio(5, 'enrollment_request', 'Escríbenos: https://wa.me/51972021374?text=Hola%2C%20deseo%20consultar.'),
    ],
  },
  {
    clave: 2, visitante: 'B21C', probador: false, ultima_local: '25/11/2026 07:43', total: 2,
    temas: [], utiles: 0, no_utiles: 1,
    etapas: ['reclamos'], privacidad: true, contingencia: true, vista_previa: 'Ahora mismo no puedo responder esa consulta.',
    intercambios: [
      intercambio(3, null, 'Parece que incluiste un nombre o dato personal.', { privacidad: true, contingencia: true }),
      intercambio(4, null, 'Ahora mismo no puedo responder esa consulta.', { contingencia: true, voto: 'down' }),
    ],
  },
];

/** Cuántas veces ha llegado cada mensaje de prueba: «falla una vez» falla solo la primera. */
const llegadas = new Map();

const CURSO_REPORTE = { codigo: 'CUR-001', nombre: 'Curso de prueba 1' };

/** Reportes: misma forma que `ReporteController::index` (filas del lote actual + `resumen` de totales). */
function reporte(tipo) {
  const meta = { lote: 1, lotes: 1, tamano_lote: 50, filtros: {}, cursos: [{ id: 1, ...CURSO_REPORTE }] };
  if (tipo === 'cobranza') {
    return {
      tipo,
      data: [
        { id: 1, obligacion: 'obl-1', estudiante: 'Ana Quispe Rojas', dni: '70000001', curso: CURSO_REPORTE, concepto: 'Matrícula', total: '250.00', pagado: '100.00', saldo: '150.00', estado: 'parcial' },
        { id: 2, obligacion: 'obl-2', estudiante: 'Luis Torres Díaz', dni: '70000002', curso: CURSO_REPORTE, concepto: 'Matrícula', total: '250.00', pagado: '250.00', saldo: '0.00', estado: 'pagada' },
      ],
      resumen: { obligaciones: 2, total_facturado: '500.00', cobrado: '350.00', saldo_pendiente: '150.00' },
      meta: { ...meta, lotes: 2, total: 2 },
    };
  }
  if (tipo === 'certificados') {
    return {
      tipo,
      columnas: [
        { titulo: 'Código', formato: 'texto' }, { titulo: 'Estudiante', formato: 'texto' },
        { titulo: 'Emisión', formato: 'fecha' }, { titulo: 'Estado', formato: 'estado_certificado' },
      ],
      data: [
        { clave: 'c1', enlace: '/admin/academico/certificados?buscar=HORUS-2026-0001', celdas: ['HORUS-2026-0001', 'Ana Quispe Rojas', '2026-11-28', 'emitido'] },
        { clave: 'c2', enlace: null, celdas: ['HORUS-2026-0002', 'Luis Torres Díaz', '2026-11-29', 'anulado'] },
      ],
      resumen: [{ etiqueta: 'Emitidos', valor: '1' }, { etiqueta: 'Anulados', valor: '1' }],
      meta: { ...meta, total: 2 },
    };
  }
  return {
    tipo: 'matriculas',
    data: [
      { id: 1, estudiante: 'Ana Quispe Rojas', curso: CURSO_REPORTE, fecha: '2026-11-19', estado: 'pendiente', monto_pagado: '0.00' },
      { id: 2, estudiante: 'Luis Torres Díaz', curso: CURSO_REPORTE, fecha: '2026-11-18', estado: 'pagada', monto_pagado: '250.00' },
    ],
    resumen: { estudiantes: 2, cursos: 1, matriculas: 2, ingresos: '250.00' },
    meta: { ...meta, total: 2 },
  };
}

function manejarPanel(req, res, ruta, consulta, cuerpo) {
  if (ruta === 'auth/csrf') return enviar(res, 200, { csrf_token: 'csrf-de-prueba' });
  if (ruta === 'auth/login' && req.method === 'POST') {
    // «dosfa@…» tiene 2FA: sin código, Laravel pide el código (422 `2fa_requerido`). El resto, credenciales incorrectas.
    if (cuerpo?.email === 'dosfa@example.test' && !cuerpo?.codigo_2fa) {
      return enviar(res, 422, { message: 'Ingresa el código de verificación en dos pasos.', code: '2fa_requerido', errors: { codigo_2fa: ['Ingresa tu código TOTP o un código de recuperación.'] } });
    }
    return enviar(res, 422, { message: 'Estas credenciales no coinciden con nuestros registros.', code: 'credenciales' });
  }
  if (ruta === 'auth/registro' && req.method === 'POST') {
    if (cuerpo?.email === 'existe@example.test') return enviar(res, 422, { message: 'Revisa los campos.', code: 'validacion', errors: { email: ['Este correo ya está registrado.'] } });
    return enviar(res, 201, { message: 'Tu cuenta se creó. Un administrador debe habilitar tu acceso.' });
  }
  if (ruta === 'auth/contrasena/solicitar' && req.method === 'POST') {
    return enviar(res, 200, { message: 'Si el correo está registrado, te enviamos un enlace para restablecer la contraseña.' });
  }
  if (ruta === 'auth/contrasena/restablecer' && req.method === 'POST') {
    if (cuerpo?.token !== 'token-valido') return enviar(res, 422, { message: 'Revisa los campos.', code: 'validacion', errors: { token: ['El enlace de recuperación venció o ya se usó.'] } });
    return enviar(res, 200, { message: 'Tu contraseña se actualizó. Ya puedes iniciar sesión.' });
  }
  if (ruta === 'auth/sesion') return enviar(res, 200, { data: SESION });
  if (ruta === 'compartido/auditoria' && req.method === 'GET') {
    const accion = consulta.get('accion');
    const respuesta = listado(AUDITORIA.filter((a) => !accion || a.accion === accion), consulta, []);
    return enviar(res, 200, { ...respuesta, meta: { ...respuesta.meta, acciones: [{ clave: 'updated', etiqueta: 'Editó' }, { clave: 'login_failed', etiqueta: 'Acceso fallido' }], secciones: [{ clave: 'matricula', etiqueta: 'Matrículas' }] } });
  }
  if (ruta === 'compartido/usuarios/roles-asignables') return enviar(res, 200, { data: ['admin', 'coordinador', 'secretaria', 'caja'] });
  if (ruta === 'compartido/usuarios' && req.method === 'GET') {
    const estado = consulta.get('estado');
    const eliminados = consulta.get('eliminados') === '1';
    const filas = USUARIOS.filter((u) => u.eliminado === eliminados && (estado !== 'suspendido' || u.suspendido));
    return enviar(res, 200, listado(filas, consulta, ['nombre', 'email']));
  }
  if (/^compartido\/usuarios\/\d+\/suspender$/.test(ruta) && req.method === 'POST') {
    return enviar(res, 200, { message: `Cuenta suspendida por ${cuerpo?.dias ?? 30} día(s).` });
  }
  if (ruta === 'compartido/roles' && req.method === 'GET') {
    return enviar(res, 200, { data: ROLES, meta: { permisos: [...new Set(ROLES.flatMap((r) => r.permisos))] } });
  }
  if (ruta === 'compartido/reclamaciones' && req.method === 'GET') {
    const estado = consulta.get('estado');
    const filas = RECLAMACIONES.filter((r) => !estado || r.estado === estado);
    const base = listado(filas, consulta, ['numero', 'consumidor']);
    return enviar(res, 200, { ...base, meta: { ...base.meta,
      metricas: { total: 2, quejas: 1, reclamos: 1, abiertos: 1 }, plazos: { vencidas: 0, vencen_hoy: 0, por_vencer: 1 },
      responsables: [{ id: 2, name: 'Coordinadora Ficticia' }], codigo_libro: 'LRV-PRUEBA-001' } });
  }
  if (ruta === 'compartido/reclamaciones/asignar-lote' && req.method === 'POST') {
    return enviar(res, 200, { message: `${cuerpo?.identificadores?.length ?? 0} caso(s) asignado(s).` });
  }
  if (ruta === `compartido/reclamaciones/${RECLAMACION_UUID}` && req.method === 'GET') return enviar(res, 200, { data: EXPEDIENTE, meta: META_EXPEDIENTE });
  if (ruta === `compartido/reclamaciones/${RECLAMACION_UUID}/hoja` && req.method === 'GET') {
    return enviar(res, 200, { data: { id: RECLAMACION_UUID, numero: '2026-000001', tipo: 'reclamo', canal: 'web', canal_etiqueta: 'Libro virtual',
      texto_oficial: 'DATOS DEL CONSUMIDOR\nConsumidor Ficticio\n\nDETALLE\nEl aula no estaba disponible.', respuesta: null, respondida_local: null, impresa_local: '04/12/2026 10:00' } });
  }
  if (ruta === `compartido/reclamaciones/${RECLAMACION_UUID}/gestion` && req.method === 'POST') {
    return enviar(res, 200, { message: 'Nota interna registrada.' });
  }
  if (/^compartido\/reclamaciones\/[0-9a-f-]{36}(\/hoja)?$/.test(ruta)) return enviar(res, 404, { message: 'No encontrado.' });
  if (ruta === 'compartido/reclamaciones-mensajes' && req.method === 'GET') {
    return enviar(res, 200, { ...listado([{ id: '00000000-0000-4000-8000-000000000009', nombre: 'Persona Ficticia', telefono: '900000000', correo: 'persona@example.test', asunto: 'Cursos', mensaje: 'Consulta sintética sobre un curso.', estado: 'nuevo', recibido_local: '28/11/2026 10:00', atendido_por: null, atendido_local: null }], consulta, []) });
  }
  if (ruta === 'compartido/perfil' && req.method === 'GET') {
    return enviar(res, 200, { data: { id: 1, nombre: 'Administrador de prueba', email: 'admin@example.test', telefono: null, roles: ['admin'],
      preferencias_notificacion: { interno: true, email: false, whatsapp: false, whatsapp_consentimiento: false, recordatorio_cuotas: true, recordatorio_sesiones: true, recordatorio_reclamaciones: true, alerta_accesos: true },
      two_factor_habilitado: false, debe_cambiar_clave: false } });
  }
  if (ruta === 'compartido/perfil' && req.method === 'PUT') return enviar(res, 200, { message: 'Tu perfil se actualizó correctamente.' });
  if (ruta === 'compartido/perfil/preferencias' && req.method === 'PUT') return enviar(res, 200, { message: 'Preferencias guardadas.' });
  if (ruta === 'compartido/perfil/sesiones' && req.method === 'GET') {
    return enviar(res, 200, { data: { disponible: true, sesiones: [
      { identificador: 'a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1', ip: '127.0.0.1', navegador: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', ultima_actividad: '2026-12-04T15:00:00Z', actual: true },
      { identificador: 'b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2', ip: '10.0.0.2', navegador: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1', ultima_actividad: '2026-12-03T20:00:00Z', actual: false },
    ] } });
  }
  if (/^compartido\/perfil\/sesiones\/([\w-]+\/cerrar|cerrar-otras)$/.test(ruta) && req.method === 'POST') {
    if (cuerpo?.current_password !== 'Clave-correcta1') return enviar(res, 422, { message: 'Revisa los campos.', code: 'validacion', errors: { current_password: ['La contraseña actual no es correcta.'] } });
    return enviar(res, 200, { message: 'Sesión cerrada.' });
  }
  if (ruta === 'compartido/perfil/2fa/iniciar' && req.method === 'POST') {
    return enviar(res, 200, { message: 'Escanea la clave.', data: { secreto: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/Horus:admin?secret=JBSWY3DPEHPK3PXP' } });
  }
  if (ruta === 'compartido/salud' && req.method === 'GET') {
    return enviar(res, 200, { data: { estado: 'alerta', revisado_en: '2026-12-04T15:00:00Z', comprobaciones: [
      { clave: 'base_datos', etiqueta: 'Base de datos', estado: 'ok', detalle: 'Conexión correcta.' },
      { clave: 'cola', etiqueta: 'Cola de trabajos', estado: 'alerta', detalle: '3 trabajos fallidos en las últimas 24 h.' },
    ] } });
  }
  if (ruta === 'compartido/respaldo/copias' && req.method === 'GET') {
    return enviar(res, 200, { data: { programado: true, retencion_dias: 14, minimo: 3, copias: [
      { nombre: 'horus-2026-12-04.sql.gz', bytes: 2_500_000, fecha_local: '04/12/2026 03:00', sha256: 'a'.repeat(64) },
    ] } });
  }
  if (ruta === 'compartido/respaldo' && req.method === 'GET') {
    return enviar(res, 200, { data: { aviso: 'Exportación de prueba.', historial: [{ id: 1, fecha_local: '03/12/2026 18:00', usuario: 'Administrador de prueba', tablas: 3 }], contenido: [
      { clave: 'estudiantes', etiqueta: 'Estudiantes', grupo: 'academico', registros: 1 },
      { clave: 'reclamaciones', etiqueta: 'Reclamaciones', grupo: 'atencion', registros: 0 },
      { clave: 'mensajes_contacto', etiqueta: 'Mensajes de contacto', grupo: 'atencion', registros: 1 },
    ] } });
  }
  if (ruta === 'academico/busqueda' && req.method === 'GET') {
    // «nadie» no coincide con nada; cualquier otra búsqueda devuelve un estudiante, una convocatoria y un certificado.
    const q = consulta.get('q') ?? '';
    const vacio = q.includes('nadie');
    return enviar(res, 200, { data: { consulta: q, grupos: {
      estudiantes: vacio ? [] : [{ id: 1, texto: 'Quispe Rojas, Ana', detalle: 'DNI 70000001' }],
      matriculas: [], cursos: [],
      ediciones: vacio ? [] : [{ identificador: '11111111-1111-4111-8111-111111111111', texto: 'CNV-2026-0001', detalle: 'Curso de prueba 1' }],
      certificados: vacio ? [] : [{ codigo: 'HORUS-2026-0001', texto: 'HORUS-2026-0001 · Ana Quispe Rojas', detalle: 'Curso de prueba 1' }],
    } } });
  }
  if (ruta === 'academico/resumen') return enviar(res, 200, { data: RESUMEN });

  if (ruta === 'compartido/notificaciones/recientes') {
    return enviar(res, 200, { data: [], meta: { pendientes: 3, conteos: { aprobaciones_pendientes: 2 } } });
  }
  if (ruta === 'compartido/notificaciones') {
    const estado = consulta.get('estado');
    const filas = NOTIFICACIONES.filter((n) => !estado || (estado === 'leidas' ? n.leida : !n.leida));
    const respuesta = listado(filas, consulta, []);
    return enviar(res, 200, { ...respuesta, meta: { ...respuesta.meta, pendientes: NOTIFICACIONES.filter((n) => !n.leida).length, tipos: [{ clave: 'success', etiqueta: 'Éxito' }, { clave: 'recordatorio_cuota', etiqueta: 'Recordatorio de cuota' }] } });
  }
  if (/^compartido\/notificaciones\/\d+\/leida$/.test(ruta) && req.method === 'POST') return enviar(res, 200, { message: 'Notificación marcada como leída.' });
  if (ruta === 'compartido/aprobaciones' && req.method === 'GET') {
    const estado = consulta.get('estado');
    const alcance = consulta.get('alcance');
    const filas = APROBACIONES.filter((a) => (!estado || a.estado === estado) && (alcance !== 'mias' || a.es_propia) && (alcance !== 'para_mi' || a.puede_resolver));
    return enviar(res, 200, listado(filas, consulta, ['titulo', 'referencia']));
  }
  if (/^compartido\/aprobaciones\/\d+\/(aprobar|rechazar)$/.test(ruta) && req.method === 'POST') {
    return enviar(res, 200, { message: ruta.endsWith('aprobar') ? 'Solicitud aprobada.' : 'Solicitud rechazada.' });
  }

  if (ruta === 'compartido/asistente' && req.method === 'GET') {
    const vista = new URLSearchParams(consulta).get('vista') ?? 'resumen';
    const base = { vista, horus_ai: { habilitado: true } };
    if (vista === 'conversaciones') {
      return enviar(res, 200, {
        data: { ...base, conversaciones: CONVERSACIONES_ASISTENTE, temas: ['followup_attribute', 'training_info'], con_votos: true, con_whatsapp: true, separa_canal: true },
        meta: { pagina: 1, por_pagina: 10, total: CONVERSACIONES_ASISTENTE.length, paginas: 1, orden: '', filtros: {} },
      });
    }
    return enviar(res, 200, { data: vista === 'resumen' ? { ...base, metricas: METRICAS_ASISTENTE } : base });
  }
  if (ruta === 'compartido/asistente/mensaje' && req.method === 'POST') {
    const mensaje = String(cuerpo?.mensaje ?? '');
    const veces = (llegadas.get(mensaje) ?? 0) + 1;
    llegadas.set(mensaje, veces);
    if (mensaje === 'falla una vez' && veces === 1) {
      return enviar(res, 503, { message: 'El asistente no está disponible.', code: 'no_disponible' });
    }
    const responder = () => enviar(res, 200, { respuesta: `Respuesta de prueba a: ${mensaje}` });
    // «lento» tarda lo bastante para ver el indicador «escribiendo».
    return mensaje === 'lento' ? setTimeout(responder, 1200) : responder();
  }

  if (ruta === 'academico/reportes' && req.method === 'GET') return enviar(res, 200, reporte(consulta.get('tipo') ?? 'matriculas'));

  if (ruta === 'academico/estudiantes' && req.method === 'GET') return enviar(res, 200, listado(ESTUDIANTES, consulta, ['dni', 'nombres', 'apellidos']));
  if (ruta === 'academico/matriculas' && req.method === 'GET') return enviar(res, 200, listado(MATRICULAS, consulta, []));
  if (ruta === 'academico/cursos' && req.method === 'GET') return enviar(res, 200, listado(CURSOS, consulta, ['codigo', 'nombre']));
  // Ficha de una matrícula y su obligación de pago: la 1 tiene un cobro fraccionado con un abono; la 2 está anulada y sin cobro.
  const fichaMatricula = /^academico\/matriculas\/(\d+)$/.exec(ruta);
  if (fichaMatricula && req.method === 'GET') {
    const m = MATRICULAS.find((x) => x.id === Number(fichaMatricula[1]));
    if (!m) return enviar(res, 404, { message: 'La matrícula no existe.', code: 'no_encontrado' });
    const conCobro = m.id === 1;
    return enviar(res, 200, {
      data: {
        ...m, estado_cobro: conCobro ? 'parcial' : 'sin_obligacion', obligacion_identificador: conCobro ? '22222222-2222-4222-8222-222222222222' : null,
        saldo_cobro: conCobro ? '150.00' : null, monto_pagado: conCobro ? '100.00' : '0.00',
        estudiante: { ...m.estudiante, telefono: '987654321', email: 'persona@ejemplo.test' },
        observaciones: null, motivo_anulacion: m.estado === 'anulada' ? 'Cambio de horario solicitado por el estudiante.' : null,
        curso_cupos_disponibles: 3, creado_en: AHORA, actualizado_en: AHORA,
        historial: [
          { id: 1, accion: 'matricula_creada', fecha: AHORA, usuario: 'Administrador de prueba', efecto_cupo: 'ocupa', campos: [], estado_anterior: null, estado_nuevo: 'pendiente' },
          ...(m.estado === 'anulada' ? [{ id: 2, accion: 'matricula_anulada', fecha: AHORA, usuario: 'Administrador de prueba', efecto_cupo: 'libera', campos: ['estado'], estado_anterior: 'pendiente', estado_nuevo: 'anulada' }] : []),
        ],
      },
    });
  }
  const obligacionMatricula = /^academico\/matriculas\/(\d+)\/obligacion$/.exec(ruta);
  if (obligacionMatricula && req.method === 'GET') {
    if (obligacionMatricula[1] !== '1') return enviar(res, 200, { data: null });
    return enviar(res, 200, {
      data: {
        identificador: '22222222-2222-4222-8222-222222222222', matricula_id: 1,
        estudiante: { id: 1, dni: '70000001', nombre: 'Ana Quispe Rojas', telefono: '987654321', email: 'persona@ejemplo.test' },
        edicion: null, concepto: 'Curso de prueba 1', plan: 'fraccionado', estado: 'parcial', moneda: 'PEN',
        monto_total: '250.00', pagado: '100.00', pendiente_confirmar: '0.00', saldo: '150.00',
        proxima_cuota: { numero: 2, vence: '2026-12-20', saldo: '150.00', vencida: false },
        motivo_anulacion: null,
        certificado_vigente: 'HORUS-2026-0001',
        cuotas: [
          { numero: 1, monto: '100.00', vence: '2026-11-20', pagado: '100.00', saldo: '0.00' },
          { numero: 2, monto: '150.00', vence: '2026-12-20', pagado: '0.00', saldo: '150.00' },
        ],
        transacciones: [
          { identificador: '33333333-3333-4333-8333-333333333333', tipo: 'pago', estado: 'confirmada', monto: '100.00', metodo: 'Yape', metodo_codigo: 'yape', registrado_por_yo: true, fecha_pago: '2026-11-19', referencia: '004512', motivo: null, reversa_de: null, revertida: false, reverso_aprobacion: 'aprobado', tiene_comprobante: false, imagen_repetida: null, tipo_comprobante: null },
        ],
      },
    });
  }
  if (/^academico\/pagos\/transacciones\/[\w-]+\/reversar$/.test(ruta) && req.method === 'POST') {
    return enviar(res, 200, { message: 'El pago se anuló.', data: null });
  }
  // Ficha de un estudiante (modal del listado). El 1 trae datos antiguos que hoy no se aceptarían; los demás, válidos.
  const fichaEstudiante = /^academico\/estudiantes\/(\d+)$/.exec(ruta);
  if (fichaEstudiante && req.method === 'GET') {
    const estudiante = ESTUDIANTES.find((e) => e.id === Number(fichaEstudiante[1]));
    if (!estudiante) return enviar(res, 404, { message: 'El estudiante no existe.', code: 'no_encontrado' });
    const antiguo = estudiante.id === 1;
    return enviar(res, 200, {
      data: {
        ...estudiante, estado: 'activo', eliminado: false, email: 'persona@ejemplo.test',
        telefono: antiguo ? '93812883' : '987654321', fecha_nacimiento: antiguo ? '2026-11-23' : '1998-05-14', direccion: null,
        actualizado_en: AHORA,
        historial: [{ id: 1, accion: 'estudiante_creado', fecha: AHORA, usuario: 'Administrador de prueba', campos: [], estado_anterior: null, estado_nuevo: null }],
        matriculas: [
          { id: 1, curso: { id: 5, codigo: 'CUR-005', nombre: 'Gestión de pequeños negocios', enlace_grupo_whatsapp: null }, convocatoria: null, estado: 'pagada', fecha: '2026-11-25', estado_cobro: 'pagada', monto_total: '390.00', pagado: '390.00', saldo: '0.00' },
          { id: 2, curso: { id: 1, codigo: 'CUR-001', nombre: 'Curso de prueba 1', enlace_grupo_whatsapp: null }, convocatoria: { identificador: '11111111-1111-4111-8111-111111111111', codigo: 'CNV-2026-0001' }, estado: 'pendiente', fecha: '2026-11-10', estado_cobro: 'parcial', monto_total: '250.00', pagado: '100.00', saldo: '150.00' },
        ],
      },
    });
  }
  if (ruta === 'academico/certificados' && req.method === 'GET' && consulta.get('estudiante_id')) {
    return enviar(res, 200, { data: [], meta: { total: 0, pagina: 1, por_pagina: 20, paginas: 1, orden: '-emitido_en', filtros: {} } });
  }
  if (ruta === 'academico/certificados' && req.method === 'GET') {
    const estado = consulta.get('estado');
    const buscar = (consulta.get('buscar') ?? '').toLowerCase();
    const filas = CERTIFICADOS.filter((c) => (!estado || c.estado === estado) && (!buscar || `${c.codigo} ${c.estudiante.dni} ${c.estudiante.nombre}`.toLowerCase().includes(buscar)));
    const r = listado(filas, consulta, []);
    return enviar(res, 200, { data: r.data, meta: { ...r.meta, orden: consulta.get('sort') ?? '-emitido_en', cursos: [{ id: 1, codigo: 'CUR-001', nombre: 'Curso de prueba 1' }] } });
  }
  const anulacion = /^academico\/certificados\/([^/]+)\/anular$/.exec(ruta);
  if (anulacion && req.method === 'POST') return enviar(res, 200, { message: 'Certificado anulado.' });
  // Ficha de un curso (modal del listado) y sus ediciones.
  const fichaCurso = /^academico\/cursos\/(\d+)$/.exec(ruta);
  if (fichaCurso && req.method === 'GET') {
    const curso = CURSOS.find((c) => c.id === Number(fichaCurso[1]));
    if (!curso) return enviar(res, 404, { message: 'El curso no existe.', code: 'no_encontrado' });
    return enviar(res, 200, {
      data: {
        ...curso, descripcion: 'Descripción de prueba del curso.', horario: 'Lun 18:00–20:00', actualizado_en: AHORA, matriculas_activas: 1,
        historial: [
          { id: 2, accion: 'curso_actualizado', fecha: AHORA, usuario: 'Administrador de prueba', campos: ['modalidad', 'horario'], estado_anterior: null, estado_nuevo: null },
          { id: 1, accion: 'curso_creado', fecha: AHORA, usuario: 'Administrador de prueba', campos: [], estado_anterior: null, estado_nuevo: null },
        ],
        estudiantes: [{ id: 1, nombre: 'Ana Quispe Rojas', matricula_id: 1, estado_matricula: 'pendiente', fecha_matricula: '2026-11-10' }],
      },
    });
  }
  // Curso 1: ficha publicada con datos viejos, distintos de los del curso. Los demás, sin ficha.
  const publicacion = /^academico\/cursos\/(\d+)\/publicacion$/.exec(ruta);
  // Curso 3: ficha publicada con la vigencia vencida. Curso 4: borrador con una fecha de inicio que ya pasó.
  if (publicacion && req.method === 'GET') {
  if (publicacion && req.method === 'PUT') {
    const datos = cuerpo ?? {};
    const publicar = datos.publicar !== false;
    return enviar(res, 200, {
      message: publicar ? 'La ficha pública fue autorizada.' : 'La ficha se guardó como borrador: todavía no se muestra en la web.',
      data: {
        revision: 'publicacion-2', publicable: true,
        ficha: { ...FICHA_BASE, ...datos, imagen_url: null, publicada: publicar, autorizado_en: AHORA },
        visibilidad: publicar ? { visible: true, motivo: null } : { visible: false, motivo: 'no_publicada' },
      },
    });
  }
    return enviar(res, 200, {
    const id = publicacion[1];
    const ficha = id === '1' ? FICHA_BASE
      : id === '3' ? { ...FICHA_BASE, vigente_hasta: '2026-01-31' }
        : id === '4' ? { ...FICHA_BASE, publicada: false, fecha_inicio: '2026-01-10' } : null;
    const visibilidad = id === '1' ? { visible: true, motivo: null } : id === '3' ? { visible: false, motivo: 'vencida' } : { visible: false, motivo: 'no_publicada' };
      data: {
        revision: 'publicacion-1',
        publicable: true,
        ficha,
        visibilidad,
        sugerencias: {
          titulo: 'Curso de prueba 1', resumen: 'Descripción de prueba del curso.', resumen_aviso: null, modalidad: 'presencial',
          horario: 'Lun 18:00–20:00', duracion: '180 horas', vigente_desde: '2026-11-30', vigente_hasta: '2026-12-30',
        },
      },
    });
  }
  if (ruta === 'academico/convocatorias' && req.method === 'GET') {
    return enviar(res, 200, {
      data: [{
        identificador: '11111111-1111-4111-8111-111111111111', codigo: 'CNV-2026-0001', nombre: 'Edición de prueba', nombre_propio: null,
        curso: { id: 1, codigo: 'CUR-001', nombre: 'Curso de prueba 1' }, modalidad: 'presencial', estado: 'abierta',
        fecha_inicio: '2026-12-01', fecha_fin: '2026-12-30', cupos: { maximos: 10, disponibles: 8, ocupados: 2 }, revision: 'r1', avisos: [],
      }],
      meta: { total: 1, pagina: 1, por_pagina: 20, paginas: 1, orden: '-inicio', filtros: {} },
    });
  }
  // Ficha de la convocatoria de prueba, con su horario, dos matriculados y la lista de espera vacía.
  if (ruta === 'academico/convocatorias/11111111-1111-4111-8111-111111111111' && req.method === 'GET') {
    return enviar(res, 200, {
      data: {
        identificador: '11111111-1111-4111-8111-111111111111', codigo: 'CNV-2026-0001', nombre: 'Edición de prueba', nombre_propio: null,
        curso: { id: 1, codigo: 'CUR-001', nombre: 'Curso de prueba 1' }, modalidad: 'presencial', estado: 'abierta',
        fecha_inicio: '2026-12-01', fecha_fin: '2026-12-30', cupos: { maximos: 10, disponibles: 8, ocupados: 2 }, avisos: [],
        horarios: [{ dia_semana: 2, hora_inicio: '18:00', hora_fin: '20:00' }, { dia_semana: 4, hora_inicio: '18:00', hora_fin: '20:00' }],
        creado_en: AHORA, revision: 'r1',
        matriculados: [
          { id: 1, fecha: '2026-11-19', estado: 'pendiente', estudiante: { id: 1, dni: '70000001', nombre: 'Ana Quispe Rojas', email: 'persona@ejemplo.test', telefono: '987654321' }, obligacion: { identificador: '22222222-2222-4222-8222-222222222222', estado: 'parcial', monto_total: '250.00', pagado: '100.00', saldo: '150.00' } },
          { id: 3, fecha: '2026-11-21', estado: 'pagada', estudiante: { id: 3, dni: '70000003', nombre: 'Rosa Chávez León', email: null, telefono: null }, obligacion: { identificador: '44444444-4444-4444-8444-444444444444', estado: 'pagada', monto_total: '250.00', pagado: '250.00', saldo: '0.00' } },
        ],
      },
    });
  }
  if (ruta === 'academico/convocatorias/11111111-1111-4111-8111-111111111111' && req.method === 'DELETE') {
    return enviar(res, 200, { message: 'La convocatoria se eliminó correctamente.' });
  }
  if (ruta === 'academico/convocatorias/11111111-1111-4111-8111-111111111111/lista-espera' && req.method === 'GET') {
    return enviar(res, 200, { data: { cupos_disponibles: 8, hay_cupo: true, admite_matriculas: true, total: 0, items: [] } });
  }

  if (ruta === 'academico/estudiantes' && req.method === 'POST') {
    const datos = cuerpo ?? {};
    // DNI 11111111: simula «ya registrado» para probar que el error de Laravel cae en su campo.
    if (datos.dni === '11111111') {
      return enviar(res, 422, { message: 'Los datos no son válidos.', code: 'validacion', errors: { dni: ['Este DNI ya está registrado.'] } });
    }
    return enviar(res, 201, { message: 'Estudiante registrado correctamente.', data: { ...ESTUDIANTES[0], id: 999, ...datos } });
  }
  if (ruta === 'academico/consultas/dni' && req.method === 'POST') {
    return enviar(res, 200, { data: { nombres: 'ANA', apellidos: 'QUISPE ROJAS', ya_registrado_como_estudiante: false } });
  }

  return enviar(res, 404, { message: `Ruta no simulada: ${req.method} ${ruta}`, code: 'no_encontrado' });
}

const RUTAS_PUBLICAS = new Set(['auth/csrf', 'auth/login', 'auth/registro', 'auth/contrasena/solicitar', 'auth/contrasena/restablecer']);

const servidor = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');

  if (url.pathname === '/__peticiones') {
    if (req.method === 'DELETE') {
      peticiones.length = 0;
      llegadas.clear();
    }
    return enviar(res, 200, peticiones);
  }

  // Verificación pública de certificados (`/api/public/v1/certificados/{codigo}`): la consume la página /verificar.
  const verificacion = /^\/api\/public\/v1\/certificados\/([A-Za-z0-9-]+)$/.exec(url.pathname);
  if (verificacion) {
    const codigo = verificacion[1];
    const base = { codigo, curso: 'Excel Empresarial', duracion_horas: 40, edicion: 'ED-2026-01', fecha_emision: '2026-12-20', titular_abreviado: 'A. P. C.' };
    if (codigo === 'HORUS-2026-0001') return enviar(res, 200, { data: { ...base, valido: true, estado: 'emitido' } });
    if (codigo === 'HORUS-2026-0002') return enviar(res, 200, { data: { ...base, valido: false, estado: 'anulado' } });
    if (codigo === 'HORUS-2026-0500') return enviar(res, 500, { message: 'Error simulado.' });
    return enviar(res, 404, { message: 'No se encontró un certificado con ese código.' });
  }

  const prefijo = '/api/panel/v1/';
  if (!url.pathname.startsWith(prefijo)) return enviar(res, 404, { message: 'No es la API del panel.', code: 'no_encontrado' });

  // Como en Laravel, el acceso (CSRF, login, registro y recuperación) no exige sesión; todo lo demás sí.
  const publica = RUTAS_PUBLICAS.has(url.pathname.slice(prefijo.length));
  const cookies = String(req.headers.cookie ?? '');
  if (!publica && !cookies.split(';').some((par) => par.trim() === `${COOKIE_SESION}=${VALOR_SESION}`)) {
    return enviar(res, 401, { message: 'No autenticado.', code: 'no_autenticado' });
  }

  const trozos = [];
  req.on('data', (trozo) => trozos.push(trozo));
  req.on('end', () => {
    let cuerpo = null;
    try {
      cuerpo = trozos.length > 0 ? JSON.parse(Buffer.concat(trozos).toString('utf8')) : null;
    } catch {
      cuerpo = null;
    }
    const ruta = url.pathname.slice(prefijo.length);
    peticiones.push({ metodo: req.method, ruta, consulta: Object.fromEntries(url.searchParams), cuerpo });
    manejarPanel(req, res, ruta, url.searchParams, cuerpo);
  });
});

servidor.listen(PUERTO, '127.0.0.1', () => {
  console.log(`[mock-laravel] escuchando en http://127.0.0.1:${PUERTO}`);
});
