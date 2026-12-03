import Link from 'next/link';
import { BookOpen, ClipboardList, Users, Wallet } from 'lucide-react';
import { Suspense } from 'react';
import { AccionesReporte, type VistaPreviaReporte } from '@/components/academico/acciones-reporte';
import { BotonExportarPagos } from '@/components/academico/paneles-pagos';
import { EncabezadoPagina } from '@/components/shared/ui/encabezado-pagina';
import { Casilla } from '@/components/shared/ui/casilla';
import { EstadoError, EstadoProhibido, EstadoSinResultados, EstadoVacio } from '@/components/shared/ui/estados';
import { CampoBusqueda, CampoFecha, FiltrosListado, SelectorFiltro, parametro } from '@/components/shared/ui/filtros-listado';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import { BarraProgreso } from '@/components/shared/ui/barra-progreso';
import { Paginacion } from '@/components/shared/ui/paginacion';
import { EsqueletoListado, Tabla } from '@/components/shared/ui/tabla';
import { TarjetaKpi } from '@/components/shared/ui/tarjeta-kpi';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { ETIQUETAS, etiqueta, fecha, moneda, numero, OPCIONES_COBRO } from '@/lib/panel/formato';

export const metadata = { title: 'Reportes · Gestión académica' };

const RUTA = '/admin/academico/reportes';
const FILTROS = ['tipo', 'busqueda', 'estado', 'curso_id', 'convocatoria', 'desde', 'hasta', 'eliminados'] as const;
const TIPOS_REPORTE = {
  matriculas: 'Matrículas',
  cobranza: 'Pagos',
  ediciones: 'Convocatorias',
  certificados: 'Certificados',
  estudiantes_sin_matricula: 'Sin matrícula',
} as const;
/** En la dirección del panel, «cobranza» se llama «pagos» (el nombre antiguo se sigue admitiendo). */
const TIPO_EN_URL: Partial<Record<keyof typeof TIPOS_REPORTE, string>> = { cobranza: 'pagos' };
/** Qué fecha acotan «Desde» y «Hasta» en cada tipo. */
const ETIQUETA_FECHA: Record<keyof typeof TIPOS_REPORTE, string> = {
  matriculas: 'Matrícula',
  cobranza: 'Matrícula',
  ediciones: 'Inicio',
  certificados: 'Emisión',
  estudiantes_sin_matricula: 'Registro',
};

type TipoReporte = keyof typeof TIPOS_REPORTE;
type Parametros = Record<string, string | string[] | undefined>;

interface FilaMatriculas {
  id: number;
  estudiante: string | null;
  curso: { codigo: string; nombre: string } | null;
  fecha: string;
  estado: string;
  monto_pagado: string | null;
}

interface FilaCobranza {
  id: number;
  obligacion: string;
  estudiante: string | null;
  dni: string | null;
  curso: { codigo: string; nombre: string } | null;
  concepto: string;
  total: string;
  pagado: string;
  saldo: string;
  estado: string;
}

interface ColumnaTabular {
  titulo: string;
  formato: 'texto' | 'numero' | 'fecha' | 'moneda' | 'estado_edicion' | 'estado_certificado';
}

interface FilaTabular {
  clave: string;
  enlace: string | null;
  celdas: (string | number | null)[];
}

interface ResumenTabular {
  etiqueta: string;
  valor: string;
}

interface RespuestaReporte {
  tipo?: TipoReporte;
  data: Record<string, unknown>[];
  columnas?: ColumnaTabular[];
  resumen: Record<string, unknown>;
  meta: {
    lote: number;
    lotes: number;
    tamano_lote: number;
    total: number;
    filtros: Record<string, string | boolean>;
    cursos?: { id: number; codigo: string; nombre: string }[];
    convocatorias?: { identificador: string; codigo: string; nombre: string | null }[];
    tipos?: TipoReporte[];
    montos?: boolean;
  };
}

const esTabular = (tipo: TipoReporte) => tipo === 'ediciones' || tipo === 'certificados' || tipo === 'estudiantes_sin_matricula';
const rutaDeTipo = (tipo: TipoReporte) => (tipo === 'matriculas' ? RUTA : `${RUTA}?tipo=${TIPO_EN_URL[tipo] ?? tipo}`);

/** El valor del tipo en la dirección (`pagos`) se traduce al de la API (`cobranza`). */
function tipoDeUrl(valor: string): TipoReporte {
  if (valor === 'pagos') return 'cobranza';
  return valor in TIPOS_REPORTE ? (valor as TipoReporte) : 'matriculas';
}

function textoCelda(columna: ColumnaTabular, valor: string | number | null): string {
  if (valor === null || valor === '') return '—';
  const texto = String(valor);
  if (columna.formato === 'fecha') return fecha(texto);
  if (columna.formato === 'moneda') return moneda(texto);
  if (columna.formato === 'estado_edicion') return etiqueta('estadoConvocatoria', texto);
  if (columna.formato === 'estado_certificado') return texto === 'anulado' ? 'Anulado' : 'Emitido';
  return texto;
}

export default function ReportesPage({ searchParams }: { searchParams: Promise<Parametros> }) {
  return (
    <Suspense fallback={<EsqueletoListado etiqueta="Cargando el reporte" />}>
      <Reporte searchParams={searchParams} />
    </Suspense>
  );
}

/** Los filtros viajan a Laravel con sus nombres; la página del navegador (`page`) es el lote del reporte. */
function consultaApi(parametros: Parametros, conLote: boolean): string {
  const salida = new URLSearchParams();
  for (const nombre of FILTROS) {
    const valor = parametro(parametros, nombre).trim();
    if (valor !== '') salida.set(nombre, nombre === 'tipo' ? tipoDeUrl(valor) : valor.slice(0, 200));
  }
  const lote = Number.parseInt(parametro(parametros, 'page'), 10);
  if (conLote && Number.isInteger(lote) && lote > 1) salida.set('lote', String(lote));
  const texto = salida.toString();
  return texto === '' ? '' : `?${texto}`;
}

function formatearVistaPrevia(tipo: TipoReporte, datos: RespuestaReporte): VistaPreviaReporte {
  if (esTabular(tipo)) {
    const columnas = datos.columnas ?? [];
    return {
      titulo: `Reporte: ${TIPOS_REPORTE[tipo]}`,
      subtitulo: `Lote ${datos.meta.lote} de ${datos.meta.lotes} · ${datos.meta.total} registros`,
      resumen: (datos.resumen as unknown as ResumenTabular[]) ?? [],
      cabeceras: columnas.map((c) => c.titulo),
      filas: (datos.data as unknown as FilaTabular[]).map((f) => columnas.map((c, i) => textoCelda(c, f.celdas[i] ?? null))),
    };
  }
  if (tipo === 'cobranza') {
    const filas = datos.data as unknown as FilaCobranza[];
    const etiquetasCobro: Record<string, string> = OPCIONES_COBRO;
    return {
      titulo: 'Reporte de Pagos',
      subtitulo: `Lote ${datos.meta.lote} de ${datos.meta.lotes} · ${datos.meta.total} obligaciones`,
      resumen: [
        { etiqueta: 'Obligaciones', valor: numero(Number(datos.resumen.obligaciones ?? 0)) },
        { etiqueta: 'Facturado', valor: moneda(String(datos.resumen.total_facturado ?? '0')) },
        { etiqueta: 'Cobrado', valor: moneda(String(datos.resumen.cobrado ?? '0')) },
        { etiqueta: 'Saldo pendiente', valor: moneda(String(datos.resumen.saldo_pendiente ?? '0')) },
      ],
      cabeceras: ['Matrícula', 'Estudiante', 'Curso', 'Total', 'Cobrado', 'Saldo', 'Estado'],
      filas: filas.map((f) => [
        `#${f.id}`,
        f.estudiante ?? '—',
        f.curso ? `${f.curso.codigo} · ${f.curso.nombre}` : '—',
        moneda(f.total),
        moneda(f.pagado),
        moneda(f.saldo),
        etiquetasCobro[f.estado] ?? f.estado,
      ]),
    };
  }
  const filas = datos.data as unknown as FilaMatriculas[];
  const montos = datos.meta.montos !== false;
  return {
    titulo: 'Reporte de Matrículas',
    subtitulo: `Lote ${datos.meta.lote} de ${datos.meta.lotes} · ${datos.meta.total} coincidencias`,
    resumen: [
      { etiqueta: 'Estudiantes', valor: numero(Number(datos.resumen.estudiantes ?? 0)) },
      { etiqueta: 'Cursos', valor: numero(Number(datos.resumen.cursos ?? 0)) },
      { etiqueta: 'Matrículas', valor: numero(Number(datos.resumen.matriculas ?? 0)) },
      ...(datos.resumen.ingresos !== undefined ? [{ etiqueta: 'Ingresos', valor: moneda(String(datos.resumen.ingresos)) }] : []),
    ],
    cabeceras: ['ID', 'Estudiante', 'Curso', 'Fecha', 'Estado', ...(montos ? ['Monto'] : [])],
    filas: filas.map((f) => [
      String(f.id),
      f.estudiante ?? '—',
      f.curso?.nombre ?? '—',
      fecha(f.fecha),
      etiqueta('estadoMatricula', f.estado),
      ...(montos ? [moneda(f.monto_pagado)] : []),
    ]),
  };
}

async function Reporte({ searchParams }: { searchParams: Promise<Parametros> }) {
  const parametros = await searchParams;
  const tipo = tipoDeUrl(parametro(parametros, 'tipo'));
  // Si la sesión caducó, tras entrar se vuelve al mismo reporte con sus filtros.
  const consultaLote = consultaApi(parametros, true);
  const retorno = new URLSearchParams(Object.fromEntries(FILTROS.filter((n) => parametro(parametros, n) !== '').map((n) => [n, parametro(parametros, n)]))).toString();
  const resultado = await consultarPanel<RespuestaReporte>(`academico/reportes${consultaLote}`, retorno === '' ? RUTA : `${RUTA}?${retorno}`);

  const encabezado = (acciones?: React.ReactNode) => (
    <EncabezadoPagina
      titulo="Reportes"
      descripcion="Consolidados filtrados por tipo, vista previa y exportación en Excel o PDF."
      migas={[{ etiqueta: 'Inicio', href: '/admin/academico' }, { etiqueta: 'Reportes' }]}
      acciones={acciones}
    />
  );

  if (resultado.estado === 'prohibido') {
    if (tipo !== 'matriculas') {
      return (
        <>
          {encabezado()}
          <EstadoSinResultados
            titulo="Sin permiso para este tipo de reporte"
            texto="Tu rol no tiene acceso al módulo origen de este reporte."
            accion={<Link href={RUTA} className="text-sm font-semibold text-academico-700 hover:underline">Volver al reporte de matrículas</Link>}
          />
        </>
      );
    }
    return <>{encabezado()}<EstadoProhibido volver="/admin/academico" /></>;
  }
  if (resultado.estado === 'no_encontrado') {
    const rutaBase = rutaDeTipo(tipo);
    return <>{encabezado()}<EstadoSinResultados titulo="Ese lote ya no existe" texto="Los resultados cambiaron." accion={<Link href={rutaBase} className="text-sm font-semibold text-academico-700 hover:underline">Ver el reporte desde el inicio</Link>} /></>;
  }
  if (resultado.estado !== 'ok') {
    const rutaBase = rutaDeTipo(tipo);
    const rangoInvertido = Boolean(parametro(parametros, 'desde') && parametro(parametros, 'hasta') && parametro(parametros, 'hasta') < parametro(parametros, 'desde'));
    return (
      <>
        {encabezado()}
        <EstadoError
          titulo={rangoInvertido ? 'El rango de fechas no es válido' : undefined}
          texto={rangoInvertido ? 'La fecha «hasta» debe ser igual o posterior a la fecha «desde».' : 'Inténtalo de nuevo en unos minutos.'}
          accion={
            <Link href={rutaBase} className="text-sm font-semibold text-academico-700 hover:underline">
              Limpiar filtros y volver al reporte
            </Link>
          }
        />
      </>
    );
  }

  const datos = resultado.datos;
  const { meta, resumen } = datos;
  const actuales = Object.fromEntries(FILTROS.filter((nombre) => parametro(parametros, nombre) !== '').map((nombre) => [nombre, parametro(parametros, nombre)]));
  const hayFiltros = Object.keys(meta.filtros).some((k) => k !== 'tipo');
  const rutaLimpia = rutaDeTipo(tipo);
  const montos = meta.montos !== false;
  const tiposDisponibles = meta.tipos ?? (Object.keys(TIPOS_REPORTE) as TipoReporte[]);
  const vistaPrevia = formatearVistaPrevia(tipo, datos);

  const opcionesEstado: Record<string, string> = {
    matriculas: ETIQUETAS.estadoMatricula,
    cobranza: OPCIONES_COBRO,
    ediciones: ETIQUETAS.estadoConvocatoria,
    certificados: { emitido: 'Emitido', anulado: 'Anulado' },
    estudiantes_sin_matricula: {},
  }[tipo];

  const grafico = graficoDelReporte(tipo, resumen);

  return (
    <>
      {encabezado(
        <AccionesReporte
          filtros={consultaApi(parametros, false)}
          filtrosLote={consultaApi(parametros, true)}
          tipo={tipo}
          variosLotes={meta.lotes > 1}
          vistaPrevia={vistaPrevia}
        />,
      )}

      <div className="space-y-4">
        <nav aria-label="Tipo de reporte" className="inline-flex flex-wrap gap-1 rounded-xl border border-panel-border bg-panel-surface p-1 shadow-sm">
          {(Object.entries(TIPOS_REPORTE) as [TipoReporte, string][]).filter(([clave]) => tiposDisponibles.includes(clave)).map(([clave, etiquetaTipo]) => (
            <Link
              key={clave}
              href={rutaDeTipo(clave)}
              aria-current={tipo === clave ? 'page' : undefined}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                tipo === clave ? 'bg-academico-700 text-white' : 'text-panel-muted hover:bg-panel-bg hover:text-panel-text'
              }`}
            >
              {etiquetaTipo}
            </Link>
          ))}
        </nav>

        {esTabular(tipo) ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {(resumen as unknown as ResumenTabular[]).map((dato) => (
              <TarjetaKpi key={dato.etiqueta} tono="academico" etiqueta={dato.etiqueta} valor={dato.valor} icono={<ClipboardList className="h-5 w-5" />} />
            ))}
          </div>
        ) : tipo === 'matriculas' ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <TarjetaKpi tono="academico" etiqueta="Estudiantes" valor={numero(Number(resumen.estudiantes ?? 0))} detalle={hayFiltros ? 'Con los filtros aplicados' : 'En el reporte'} icono={<Users className="h-5 w-5" />} />
            <TarjetaKpi tono="academico" etiqueta="Cursos" valor={numero(Number(resumen.cursos ?? 0))} detalle={hayFiltros ? 'Con los filtros aplicados' : 'En el reporte'} icono={<BookOpen className="h-5 w-5" />} />
            <TarjetaKpi tono="academico" etiqueta="Matrículas en el reporte" valor={numero(Number(resumen.matriculas ?? 0))} detalle={hayFiltros ? 'Con los filtros aplicados' : 'Sin filtros'} icono={<ClipboardList className="h-5 w-5" />} />
            {resumen.ingresos !== undefined ? (
              <TarjetaKpi tono="academico" etiqueta="Ingresos (libro de pagos)" valor={moneda(String(resumen.ingresos))} detalle="Confirmado neto del filtro" icono={<Wallet className="h-5 w-5" />} />
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <TarjetaKpi tono="academico" etiqueta="Obligaciones" valor={numero(Number(resumen.obligaciones ?? 0))} icono={<ClipboardList className="h-5 w-5" />} />
              <TarjetaKpi tono="academico" etiqueta="Total facturado" valor={moneda(String(resumen.total_facturado ?? '0'))} icono={<Wallet className="h-5 w-5" />} />
              <TarjetaKpi tono="academico" etiqueta="Cobrado neto" valor={moneda(String(resumen.cobrado ?? '0'))} icono={<Wallet className="h-5 w-5" />} />
              <TarjetaKpi tono="academico" etiqueta="Saldo pendiente" valor={moneda(String(resumen.saldo_pendiente ?? '0'))} icono={<Wallet className="h-5 w-5" />} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-panel-border bg-panel-surface px-4 py-3 shadow-sm">
              <p className="text-xs font-medium text-panel-muted">Caja diaria y exportaciones del libro de pagos</p>
              <BotonExportarPagos filtros={consultaApi(parametros, false)} />
            </div>
          </div>
        )}

        {grafico}

        <FiltrosListado tono="academico" ruta={rutaLimpia} hayFiltros={hayFiltros}>
          {tipo !== 'matriculas' ? <input type="hidden" name="tipo" value={TIPO_EN_URL[tipo] ?? tipo} /> : null}
          <CampoBusqueda
            tono="academico"
            nombre="busqueda"
            valor={parametro(parametros, 'busqueda')}
            marcador={tipo === 'ediciones' ? 'Código o nombre de la convocatoria' : tipo === 'estudiantes_sin_matricula' ? 'DNI, nombres o apellidos' : tipo === 'certificados' ? 'Código, estudiante o DNI' : 'Estudiante, DNI, curso o convocatoria'}
          />
          {tipo !== 'estudiantes_sin_matricula' ? (
            <>
              <SelectorFiltro
                tono="academico"
                nombre="curso_id"
                etiqueta="Curso"
                valor={parametro(parametros, 'curso_id')}
                opciones={Object.fromEntries((meta.cursos ?? []).map((c) => [String(c.id), `${c.codigo} — ${c.nombre}`]))}
              />
              {tipo !== 'ediciones' ? (
                <SelectorFiltro
                  tono="academico"
                  nombre="convocatoria"
                  etiqueta="Convocatoria"
                  valor={parametro(parametros, 'convocatoria')}
                  opciones={Object.fromEntries((meta.convocatorias ?? []).map((c) => [c.identificador, c.nombre ? `${c.codigo} — ${c.nombre}` : c.codigo]))}
                />
              ) : null}
              <SelectorFiltro tono="academico" nombre="estado" etiqueta="Estado" valor={parametro(parametros, 'estado')} opciones={opcionesEstado} />
            </>
          ) : null}
          <CampoFecha tono="academico" nombre="desde" etiqueta={`${ETIQUETA_FECHA[tipo]} desde`} valor={parametro(parametros, 'desde')} max={parametro(parametros, 'hasta') || undefined} />
          <CampoFecha tono="academico" nombre="hasta" etiqueta={`${ETIQUETA_FECHA[tipo]} hasta`} valor={parametro(parametros, 'hasta')} min={parametro(parametros, 'desde') || undefined} />
          {tipo === 'matriculas' ? (
            <Casilla key={`eliminados-${parametro(parametros, 'eliminados')}`} compacta name="eliminados" value="1" defaultChecked={parametro(parametros, 'eliminados') === '1'} etiqueta="Eliminadas" className="pb-0.5" />
          ) : null}
        </FiltrosListado>

        {datos.data.length === 0 ? (
          hayFiltros ? (
            <EstadoSinResultados titulo="Ningún registro coincide con los filtros" texto="Prueba con otros criterios o limpia los filtros." />
          ) : (
            <EstadoVacio titulo="Todavía no hay datos para este reporte" />
          )
        ) : esTabular(tipo) ? (
          <Tabla
            titulo={`${TIPOS_REPORTE[tipo]} (${meta.total}) · lote ${meta.lote} de ${meta.lotes}`}
            columnas={(datos.columnas ?? []).map((c) => (c.formato === 'moneda' || c.formato === 'numero' ? { texto: c.titulo, derecha: true } : c.titulo))}
            pie={<Paginacion meta={{ pagina: meta.lote, por_pagina: meta.tamano_lote, total: meta.total, paginas: meta.lotes, orden: '', filtros: meta.filtros }} ruta={RUTA} parametros={actuales} unidad="Lote" />}
          >
            {(datos.data as unknown as FilaTabular[]).map((fila) => (
              <tr key={fila.clave} className="hover:bg-academico-50/50">
                {(datos.columnas ?? []).map((columna, i) => {
                  const texto = textoCelda(columna, fila.celdas[i] ?? null);
                  const derecha = columna.formato === 'moneda' || columna.formato === 'numero';
                  return (
                    <td key={columna.titulo} className={`px-4 py-3 ${derecha ? 'text-right tabular-nums' : ''} ${i === 0 ? 'font-medium text-panel-text' : 'text-panel-muted'}`}>
                      {i === 0 && fila.enlace ? (
                        <Link href={fila.enlace} className="text-academico-700 hover:underline">{texto}</Link>
                      ) : columna.formato === 'estado_edicion' || columna.formato === 'estado_certificado' ? (
                        <Insignia color={colorEstado(String(fila.celdas[i] ?? ''))}>{texto}</Insignia>
                      ) : texto}
                    </td>
                  );
                })}
              </tr>
            ))}
          </Tabla>
        ) : tipo === 'cobranza' ? (
          <Tabla
            titulo={`Pagos (${meta.total}) · lote ${meta.lote} de ${meta.lotes}`}
            columnas={['Matrícula', 'Estudiante', 'Curso', { texto: 'Total', derecha: true }, { texto: 'Cobrado', derecha: true }, { texto: 'Saldo', derecha: true }, 'Estado']}
            pie={<Paginacion meta={{ pagina: meta.lote, por_pagina: meta.tamano_lote, total: meta.total, paginas: meta.lotes, orden: '', filtros: meta.filtros }} ruta={RUTA} parametros={actuales} unidad="Lote" />}
          >
            {(datos.data as unknown as FilaCobranza[]).map((fila) => (
              <tr key={fila.obligacion} className="hover:bg-academico-50/50">
                <td className="px-4 py-3 font-medium">
                  <Link href={`/admin/academico/matriculas/${fila.id}`} className="text-academico-700 hover:underline">#{fila.id}</Link>
                </td>
                <td className="px-4 py-3 text-panel-text">{fila.estudiante ?? '—'}</td>
                <td className="px-4 py-3 text-panel-muted">{fila.curso ? `${fila.curso.codigo} · ${fila.curso.nombre}` : '—'}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{moneda(fila.total)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-emerald-700">{moneda(fila.pagado)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums font-semibold">{moneda(fila.saldo)}</td>
                <td className="px-4 py-3"><Insignia color={colorEstado(fila.estado)}>{opcionesEstado[fila.estado] ?? fila.estado}</Insignia></td>
              </tr>
            ))}
          </Tabla>
        ) : (
          <Tabla
            titulo={`Matrículas (${meta.total}) · lote ${meta.lote} de ${meta.lotes}`}
            columnas={['Estudiante', 'Curso', 'Fecha', 'Estado', ...(montos ? [{ texto: 'Monto', derecha: true }] : [])]}
            pie={<Paginacion meta={{ pagina: meta.lote, por_pagina: meta.tamano_lote, total: meta.total, paginas: meta.lotes, orden: '', filtros: meta.filtros }} ruta={RUTA} parametros={actuales} unidad="Lote" />}
          >
            {(datos.data as unknown as FilaMatriculas[]).map((fila) => (
              <tr key={fila.id} className="hover:bg-academico-50/50">
                <td className="px-4 py-3 font-medium text-panel-text">
                  <Link href={`/admin/academico/matriculas/${fila.id}`} className="hover:text-academico-800 hover:underline">
                    {fila.estudiante ?? 'Estudiante no disponible'}
                  </Link>
                </td>
                <td className="px-4 py-3 text-panel-muted">
                  {fila.curso ? (
                    <>
                      <span className="text-panel-text">{fila.curso.nombre}</span>{' '}
                      <span className="text-xs">({fila.curso.codigo})</span>
                    </>
                  ) : '—'}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-panel-muted">{fecha(fila.fecha)}</td>
                <td className="px-4 py-3"><Insignia color={colorEstado(fila.estado)}>{etiqueta('estadoMatricula', fila.estado)}</Insignia></td>
                {montos ? <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-panel-muted">{moneda(fila.monto_pagado)}</td> : null}
              </tr>
            ))}
          </Tabla>
        )}
      </div>
    </>
  );
}

/** Gráfico propio de cada tipo de reporte, calculado solo con el `resumen` que ya entrega Laravel (sin series por fecha). */
function graficoDelReporte(tipo: TipoReporte, resumen: Record<string, unknown>): React.ReactNode {
  const numeroDe = (valor: unknown) => {
    const n = Number(valor ?? 0);
    return Number.isFinite(n) ? n : 0;
  };

  if (tipo === 'cobranza') {
    const facturado = numeroDe(resumen.total_facturado);
    const cobrado = numeroDe(resumen.cobrado);
    const saldo = numeroDe(resumen.saldo_pendiente);
    if (facturado <= 0) return null;
    return (
      <BarraProgreso
        titulo="Avance de cobro"
        resumen={`${Math.round((cobrado / facturado) * 100)} % cobrado`}
        total={facturado}
        segmentos={[
          { etiqueta: 'Cobrado', valor: cobrado, texto: moneda(String(cobrado)), clase: 'bg-emerald-600' },
          { etiqueta: 'Saldo pendiente', valor: saldo, texto: moneda(String(saldo)), clase: 'bg-amber-500' },
        ]}
      />
    );
  }

  return null;
}
