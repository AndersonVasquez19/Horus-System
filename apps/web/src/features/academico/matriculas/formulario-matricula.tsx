'use client';

import { CheckCircle2, CircleDollarSign, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useAdvertirCambios } from '@/components/shared/use-advertir-cambios';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo, CampoArchivo, CampoArea, CampoSeleccion } from '@/components/shared/ui/campo';
import { SelectorRemoto, type OpcionRemota } from '@/components/shared/ui/selector-remoto';
import { Skeleton } from '@/components/ui/skeleton';
import type { ConvocatoriaResumen, CursoResumen, MatriculaDetalle, OpcionSelector } from '@/features/academico/tipos';
import { ACEPTA_CAPTURA, normalizarImporte, validarCaptura } from '@/lib/panel/captura';
import { errorDeCampo } from '@/lib/panel/cliente';
import { aCentimos, deCentimos, ETIQUETAS, hoyLima, moneda, plural } from '@/lib/panel/formato';
import { ESPERA_BUSQUEDA_MS, FECHA_MINIMA, LONGITUD, METODOS_PAGO_RESPALDO, requiereCaptura } from '@/lib/panel/reglas';
import { rutas } from '@/lib/panel/rutas';
import type { ErrorPanel } from '@/lib/panel/tipos';
import { cn } from '@/lib/utils';
import { montoAEnviar, validarMatricula } from './esquema';

const MODALIDADES_COBRO = [
  { valor: 'parcial', titulo: 'Pago parcial', detalle: 'Registra una parte ahora y deja el saldo pendiente.', icono: CircleDollarSign },
  { valor: 'pagada', titulo: 'Pago completo', detalle: 'Registra el 100 % del curso ahora mismo.', icono: CheckCircle2 },
] as const;

interface InfoCurso {
  /** Precio en céntimos; `null` si el curso no tiene precio. */
  precio: number | null;
}

export interface FormularioMatriculaProps {
  /** Sin matrícula: registro. Con matrícula: edición. */
  matricula?: MatriculaDetalle;
  /** Preselección del registro (p. ej. desde la ficha del estudiante). */
  estudianteInicial?: OpcionRemota | null;
  /** Preselección del curso (p. ej. desde su ficha), solo si es elegible. */
  cursoInicial?: OpcionRemota | null;
  /** Fecha propuesta para un registro nuevo (hoy en Lima). */
  fechaInicial?: string;
  /** Edición (UUID) que se preselecciona al cargar las ediciones abiertas del curso, p. ej. desde la ficha de la convocatoria. */
  convocatoriaInicial?: string | null;
  /** Cuando vive dentro de `<Dialogo>`, elimina el envoltorio de tarjeta y delega el cierre y la advertencia de cambios. */
  enModal?: boolean;
  onCancelar?: () => void;
  onOcupado?: (ocupado: boolean) => void;
  onGuardado?: (resultado: { id: number; mensaje: string }) => void;
}

/**
 * Registro y edición de matrículas. En el registro, quien tiene permisos de cobro registra a la vez el primer pago
 * (ruta `con-pago`, con la captura del comprobante); sin ellos, o con un curso sin precio, la matrícula nace pendiente.
 * La validación vive en `esquema.ts`; Laravel vuelve a validarlo todo.
 */
export function FormularioMatricula({
  matricula,
  estudianteInicial = null,
  cursoInicial = null,
  fechaInicial = '',
  convocatoriaInicial = null,
  enModal = false,
  onCancelar,
  onOcupado,
  onGuardado,
}: FormularioMatriculaProps) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar, subir } = useOperacionPanel();
  const puedeAnular = usePuede('matriculas.anular');
  const puedeConPago = [usePuede('matriculas.crear'), usePuede('pagos.planificar'), usePuede('pagos.registrar'), usePuede('pagos.confirmar')].every(Boolean);
  const contexto = matricula ? 'editar' : 'crear';
  const hoy = fechaInicial || hoyLima();

  // Datos académicos.
  const [estudiante, setEstudiante] = useState<OpcionRemota | null>(
    matricula?.estudiante ? { id: matricula.estudiante.id, texto: `${matricula.estudiante.dni} · ${matricula.estudiante.nombre}` } : estudianteInicial,
  );
  const [curso, setCurso] = useState<OpcionRemota | null>(matricula?.curso ? { id: matricula.curso.id, texto: `${matricula.curso.codigo} · ${matricula.curso.nombre}` } : cursoInicial);
  const [cursoInfo, setCursoInfo] = useState<InfoCurso | null>(null);
  const [cursoCargadoId, setCursoCargadoId] = useState<number | null>(null);
  const [convocatorias, setConvocatorias] = useState<ConvocatoriaResumen[]>([]);
  const [convocatoria, setConvocatoria] = useState('');
  const [fechaMatricula, setFechaMatricula] = useState(matricula?.fecha ?? hoy);
  // En el registro es la modalidad de cobro. Parte en «Pago parcial»: como exige escribir un monto, no se cobra por descuido.
  const [estado, setEstado] = useState<string>(matricula?.estado ?? 'parcial');
  const [motivo, setMotivo] = useState('');
  const [observaciones, setObservaciones] = useState(matricula?.observaciones ?? '');

  // Primer pago de una matrícula nueva.
  const [metodosPago, setMetodosPago] = useState(METODOS_PAGO_RESPALDO);
  const [metodoPago, setMetodoPago] = useState('yape');
  const [montoPago, setMontoPago] = useState('');
  const [fechaPago, setFechaPago] = useState(hoy);
  const [referenciaPago, setReferenciaPago] = useState('');
  const [alertaReferencia, setAlertaReferencia] = useState<{ referencia: string; mensaje: string } | null>(null);
  const [captura, setCaptura] = useState<File | null>(null);
  const [errorCaptura, setErrorCaptura] = useState<string | null>(null);
  const claveIdempotencia = useRef(crypto.randomUUID());

  const [error, setError] = useState<ErrorPanel | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [sucio, setSucio] = useState(false);
  useAdvertirCambios(sucio && !guardando && !enModal);

  const cambiarGuardando = useCallback(
    (valor: boolean) => {
      setGuardando(valor);
      onOcupado?.(valor);
    },
    [onOcupado],
  );

  // Los métodos de pago vienen de la API; mientras tanto, los de respaldo.
  useEffect(() => {
    if (matricula || !puedeConPago) return;
    let vigente = true;
    void ejecutar<{ data: { codigo: string; nombre: string }[] }>('academico/pagos/metodos').then((res) => {
      if (vigente && res.ok && res.datos.data.length > 0) setMetodosPago(res.datos.data);
    });
    return () => {
      vigente = false;
    };
  }, [matricula, puedeConPago, ejecutar]);

  const cursoId = curso?.id;
  const cargandoCurso = !matricula && cursoId !== undefined && cursoCargadoId !== cursoId;
  const convocatoriasOfrecidas = cursoId === undefined || cargandoCurso ? [] : convocatorias;
  const precioCentimos = cursoId === undefined || cargandoCurso ? null : (cursoInfo?.precio ?? null);

  // Al elegir curso (registro): sus convocatorias abiertas con cupo y su precio.
  useEffect(() => {
    if (matricula || cursoId === undefined) return;
    let vigente = true;
    const id = encodeURIComponent(String(cursoId));
    void Promise.all([
      ejecutar<{ data: ConvocatoriaResumen[] }>(`academico/convocatorias?curso_id=${id}&vigentes=1`),
      ejecutar<{ data: CursoResumen }>(`academico/cursos/${id}`),
    ]).then(([resConv, resCurso]) => {
      if (!vigente) return;
      const lista = resConv.ok ? resConv.datos.data.filter((c) => (c.estado === 'abierta' || c.estado === 'en_curso') && c.cupos.disponibles > 0) : [];
      setConvocatorias(lista);
      const preferida = lista.find((c) => c.identificador === convocatoriaInicial);
      setConvocatoria(preferida ? preferida.identificador : convocatoriaInicial ? '' : (lista[0]?.identificador ?? ''));
      if (resCurso.ok) {
        const precio = aCentimos(String(resCurso.datos.data.precio ?? '0'));
        setCursoInfo({ precio: Number.isFinite(precio) && precio > 0 ? precio : null });
      } else {
        setCursoInfo(null);
      }
      setCursoCargadoId(cursoId);
    });
    return () => {
      vigente = false;
    };
  }, [matricula, cursoId, ejecutar, convocatoriaInicial]);

  // Un curso de S/ 0 no tiene qué cobrar: se registra sin pago (la ruta con pago rechaza importes en cero).
  const cursoSinCosto = !matricula && cursoId !== undefined && !cargandoCurso && cursoInfo !== null && cursoInfo.precio === null;
  const registraPagoAhora = !matricula && puedeConPago && !cursoSinCosto;
  const referenciaLimpia = referenciaPago.trim();
  const buscaDuplicado = registraPagoAhora && referenciaLimpia.length >= LONGITUD.referenciaPago.min;

  // Aviso (no bloquea) si el código de operación ya se registró en otro pago.
  useEffect(() => {
    if (!buscaDuplicado) return undefined;
    let vigente = true;
    const temporizador = window.setTimeout(async () => {
      const r = await ejecutar<{ data: { duplicada: boolean; coincidencias: { matricula_id: number; fecha_pago: string }[] } }>(
        `academico/pagos/verificar-referencia?referencia=${encodeURIComponent(referenciaLimpia)}`,
        'GET',
      );
      if (!vigente) return;
      if (r.ok && r.datos.data.duplicada) {
        const primera = r.datos.data.coincidencias[0];
        setAlertaReferencia({
          referencia: referenciaLimpia,
          mensaje: primera
            ? `Advertencia: este código de operación ya se registró en la matrícula #${primera.matricula_id} (${primera.fecha_pago}).`
            : 'Advertencia: este código de operación ya fue registrado anteriormente.',
        });
      } else {
        setAlertaReferencia(null);
      }
    }, ESPERA_BUSQUEDA_MS);
    return () => {
      vigente = false;
      window.clearTimeout(temporizador);
    };
  }, [ejecutar, referenciaLimpia, buscaDuplicado]);
  const alertaReferenciaVisible = buscaDuplicado && alertaReferencia?.referencia === referenciaLimpia ? alertaReferencia.mensaje : null;

  const buscarOpciones = useCallback(
    (tipo: 'estudiantes' | 'cursos') =>
      async (texto: string): Promise<OpcionRemota[] | null> => {
        const parametros = new URLSearchParams({ contexto });
        if (texto) parametros.set('q', texto);
        const resultado = await ejecutar<{ data: OpcionSelector[] }>(`academico/matriculas/opciones/${tipo}?${parametros}`);
        return resultado.ok ? resultado.datos.data : null;
      },
    [contexto, ejecutar],
  );
  const buscarEstudiantes = useCallback((texto: string) => buscarOpciones('estudiantes')(texto), [buscarOpciones]);
  const buscarCursos = useCallback((texto: string) => buscarOpciones('cursos')(texto), [buscarOpciones]);

  const requiereMotivoAnulacion = Boolean(matricula) && estado === 'anulada' && matricula?.estado !== 'anulada';
  const capturaObligatoria = requiereCaptura(metodoPago);
  const montoCentimos = aCentimos(normalizarImporte(montoPago));
  const saldoRestante = estado === 'parcial' && precioCentimos !== null && Number.isFinite(montoCentimos) && montoCentimos > 0 ? Math.max(0, precioCentimos - montoCentimos) : null;

  const estadosEdicion = opcionesEstadoEdicion(matricula, puedeAnular);

  function finalizarExito(id: number, mensaje: string) {
    if (onGuardado) return onGuardado({ id, mensaje });
    mostrar('exito', mensaje);
    router.push(rutas.matriculas.detalle(id));
    router.refresh();
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError(null);
    setErrorCaptura(null);

    const errores = validarMatricula(
      { estudianteId: estudiante?.id ?? null, cursoId: cursoId ?? null, fechaMatricula, observaciones, fechaPago, referencia: referenciaPago, monto: montoPago, motivo },
      { hoy: hoyLima(), registraPago: registraPagoAhora, modalidad: estado, precioCentimos, requiereMotivo: requiereMotivoAnulacion },
    );
    if (errores) return setError({ code: 'validacion', message: 'Revisa los campos marcados.', errors: errores });

    if (registraPagoAhora && estudiante) {
      const problema = capturaObligatoria || captura !== null ? validarCaptura(captura) : null;
      if (problema) return setErrorCaptura(captura === null ? 'Adjunta el comprobante (obligatorio para Yape y Plin).' : problema);

      const formulario = new FormData();
      formulario.append('estudiante_id', String(estudiante.id));
      if (convocatoria !== '') formulario.append('convocatoria', convocatoria);
      else formulario.append('curso_id', String(cursoId));
      formulario.append('metodo', metodoPago);
      const monto = montoAEnviar(estado, montoPago, precioCentimos);
      if (monto !== null) formulario.append('monto', monto);
      formulario.append('fecha_pago', fechaPago);
      formulario.append('fecha_matricula', fechaMatricula);
      if (observaciones.trim() !== '') formulario.append('observaciones', observaciones.trim());
      if (referenciaLimpia !== '') formulario.append('referencia', referenciaLimpia);
      formulario.append('_clave', claveIdempotencia.current);
      if (captura !== null) formulario.append('imagen', captura);

      cambiarGuardando(true);
      const resultado = await subir<{ message: string; data: { matricula_id: number; obligacion: string } }>('academico/matriculas/con-pago', formulario);
      cambiarGuardando(false);
      if (!resultado.ok) return setError(resultado.error);
      return finalizarExito(resultado.datos.data.matricula_id, resultado.datos.message);
    }

    const cuerpo = {
      estudiante_id: estudiante ? String(estudiante.id) : null,
      curso_id: curso ? String(curso.id) : null,
      ...(matricula ? {} : { convocatoria: convocatoria === '' || cursoId === undefined ? null : convocatoria, crear_obligacion: true }),
      fecha_matricula: fechaMatricula || null,
      // Sin cobro en este paso (sin permisos de pago o curso de S/ 0), la matrícula nueva nace pendiente.
      estado: matricula ? estado : 'pendiente',
      ...(requiereMotivoAnulacion ? { motivo: motivo.trim() } : {}),
      observaciones: observaciones.trim() === '' ? null : observaciones.trim(),
    };
    cambiarGuardando(true);
    const resultado = matricula
      ? await ejecutar<{ message: string; data: MatriculaDetalle }>(`academico/matriculas/${matricula.id}`, 'PUT', cuerpo)
      : await ejecutar<{ message: string; data: MatriculaDetalle }>('academico/matriculas', 'POST', cuerpo);
    cambiarGuardando(false);
    if (!resultado.ok) return setError(resultado.error);
    finalizarExito(resultado.datos.data.id, resultado.datos.message);
  }

  const err = (campo: string) => errorDeCampo(error, campo);
  const edicionSeleccionada = convocatoriasOfrecidas.find((c) => c.identificador === convocatoria) ?? null;

  return (
    <form
      onSubmit={enviar}
      onInput={() => setSucio(true)}
      onChange={() => setSucio(true)}
      noValidate
      className={enModal ? 'space-y-5' : 'space-y-5 rounded-card border border-border bg-card p-5 shadow-card sm:p-6'}
    >
      {error && error.code !== 'validacion' ? <Alerta tipo="error">{error.message}</Alerta> : null}
      {error?.code === 'validacion' ? (
        <Alerta tipo="error" titulo="No se pudo guardar la matrícula">
          Revisa los campos marcados.
        </Alerta>
      ) : null}

      {/* Datos académicos */}
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectorRemoto
            etiqueta="Estudiante"
            requerido
            valor={estudiante}
            onCambiar={setEstudiante}
            buscar={buscarEstudiantes}
            marcador="Busca por DNI o nombre"
            ayuda={matricula ? undefined : 'Solo estudiantes activos.'}
            error={err('estudiante_id')}
          />
          <SelectorRemoto
            etiqueta="Curso"
            requerido
            valor={curso}
            onCambiar={(opcion) => {
              setCurso(opcion);
              if (opcion === null) {
                setConvocatorias([]);
                setConvocatoria('');
                setCursoInfo(null);
                setCursoCargadoId(null);
              }
            }}
            buscar={buscarCursos}
            marcador="Busca por código o nombre"
            // Laravel rechaza cambiar el curso de una matrícula con edición: el cupo pertenece a esa edición.
            deshabilitado={Boolean(matricula?.convocatoria)}
            ayuda={
              matricula?.convocatoria
                ? 'Pertenece a una convocatoria: para cambiar de curso, anula esta matrícula y registra una nueva.'
                : matricula
                  ? undefined
                  : 'Solo cursos activos con cupos disponibles.'
            }
            error={err('curso_id')}
          />
        </div>

        {!matricula && cursoId !== undefined ? (
          cargandoCurso ? (
            <Skeleton className="h-12 rounded-control" aria-busy="true" aria-label="Cargando datos del curso" />
          ) : cursoInfo ? (
            <ResumenCurso precio={cursoInfo.precio} convocatoria={edicionSeleccionada} abiertas={convocatoriasOfrecidas.length} />
          ) : null
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          {matricula ? (
            matricula.convocatoria ? (
              <Campo etiqueta="Convocatoria" value={matricula.convocatoria.codigo} readOnly ayuda="Fija desde el registro." />
            ) : null
          ) : convocatoriasOfrecidas.length > 0 ? (
            <CampoSeleccion
              etiqueta="Convocatoria"
              value={convocatoria}
              onChange={(e) => setConvocatoria(e.target.value)}
              opciones={Object.fromEntries(convocatoriasOfrecidas.map((c) => [c.identificador, `${c.codigo} · ${c.cupos.disponibles}/${c.cupos.maximos} cupos`]))}
              error={err('convocatoria')}
              ayuda="Se preselecciona la convocatoria abierta más próxima."
            />
          ) : cursoId !== undefined && !cargandoCurso ? (
            <div className="sm:col-span-2">
              <Alerta tipo="aviso">Este curso no tiene convocatorias abiertas con cupos disponibles. Crea o abre una convocatoria antes de matricular.</Alerta>
            </div>
          ) : null}

          <Campo
            etiqueta="Fecha de matrícula"
            type="date"
            min={FECHA_MINIMA}
            max={hoyLima()}
            value={fechaMatricula}
            onChange={(e) => setFechaMatricula(e.target.value)}
            error={err('fecha_matricula')}
            required
          />

          {matricula ? (
            <>
              <CampoSeleccion
                etiqueta="Estado"
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                opciones={estadosEdicion}
                error={err('estado')}
                ayuda="El estado «Pagada» se actualiza automáticamente desde Pagos."
              />
              {matricula.monto_pagado !== null ? (
                <Campo etiqueta="Monto pagado (libro)" value={moneda(matricula.monto_pagado)} readOnly ayuda="Se calcula desde los pagos confirmados." />
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      {cursoSinCosto && puedeConPago ? (
        <Alerta tipo="aviso">Este curso no tiene precio definido, así que la matrícula se registra sin cobro. Para cobrar al matricular, primero ponle precio al curso.</Alerta>
      ) : null}

      {/* Primer pago (registro con permisos de cobro) */}
      {registraPagoAhora ? (
        <div className="space-y-4 border-t border-border pt-5">
          <ModalidadCobro
            valor={estado}
            onCambiar={(v) => {
              setEstado(v);
              setErrorCaptura(null);
            }}
          />

          <div className="space-y-4 rounded-control border border-border bg-muted/50 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <CampoSeleccion
                etiqueta="Método de pago"
                value={metodoPago}
                onChange={(e) => {
                  setMetodoPago(e.target.value);
                  setErrorCaptura(null);
                }}
                opciones={Object.fromEntries(metodosPago.map((m) => [m.codigo, m.nombre]))}
                error={err('metodo')}
                required
              />
              <Campo etiqueta="Fecha del pago" type="date" min={FECHA_MINIMA} max={hoyLima()} value={fechaPago} onChange={(e) => setFechaPago(e.target.value)} error={err('fecha_pago')} required />
              {estado === 'parcial' ? (
                <Campo
                  etiqueta="Monto del pago parcial (S/)"
                  type="text"
                  inputMode="decimal"
                  filtro="decimal"
                  maxLength={12}
                  value={montoPago}
                  onChange={(e) => setMontoPago(e.target.value)}
                  error={err('monto')}
                  placeholder={precioCentimos !== null ? `Menor a ${deCentimos(precioCentimos)}` : 'Ej. 100.00'}
                  ayuda={saldoRestante !== null ? `Saldo pendiente: ${moneda(deCentimos(saldoRestante))}` : 'Indica cuánto está pagando ahora.'}
                  required
                />
              ) : (
                <Campo
                  etiqueta="Monto total a cobrar (S/)"
                  type="text"
                  inputMode="decimal"
                  filtro="decimal"
                  maxLength={12}
                  value={precioCentimos !== null ? deCentimos(precioCentimos) : montoPago}
                  onChange={(e) => setMontoPago(e.target.value)}
                  readOnly={precioCentimos !== null}
                  error={err('monto')}
                  ayuda={precioCentimos !== null ? 'Cubre el 100 % del precio del curso.' : 'Selecciona un curso o indica el importe.'}
                />
              )}
              <Campo
                etiqueta="Código de operación / referencia (opcional)"
                maxLength={LONGITUD.referenciaPago.max}
                value={referenciaPago}
                onChange={(e) => setReferenciaPago(e.target.value)}
                error={err('referencia')}
                placeholder="Ej. 0123456"
              />
            </div>

            {alertaReferenciaVisible ? <Alerta tipo="aviso">{alertaReferenciaVisible}</Alerta> : null}

            <CampoArchivo
              etiqueta={capturaObligatoria ? 'Comprobante de pago (obligatorio)' : 'Comprobante de pago (opcional)'}
              requerido={capturaObligatoria}
              accept={ACEPTA_CAPTURA}
              onArchivo={setCaptura}
              error={errorCaptura ?? err('imagen')}
              ayuda={
                capturaObligatoria
                  ? 'Obligatorio para Yape y Plin. JPG, PNG, WebP o PDF de hasta 3 MB.'
                  : 'Opcional para efectivo, transferencia o depósito. JPG, PNG, WebP o PDF de hasta 3 MB.'
              }
            />
          </div>
        </div>
      ) : null}

      {requiereMotivoAnulacion ? (
        <div className="border-t border-border pt-4">
          <CampoArea
            etiqueta="Motivo de anulación"
            rows={2}
            minLength={LONGITUD.motivoMatricula.min}
            maxLength={LONGITUD.motivoMatricula.max}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            error={err('motivo')}
            required
            placeholder={`Indica brevemente el motivo (mínimo ${LONGITUD.motivoMatricula.min} caracteres)`}
          />
        </div>
      ) : null}

      <div className={matricula ? 'border-t border-border pt-4' : ''}>
        <CampoArea
          etiqueta="Observaciones (opcional)"
          rows={2}
          maxLength={2000}
          value={observaciones}
          onChange={(e) => setObservaciones(e.target.value)}
          error={err('observaciones')}
          placeholder="Notas de seguimiento, horarios o acuerdo de pago"
        />
      </div>

      <div className="pie-acciones">
        <Boton
          variante="secundario"
          onClick={() => (onCancelar ? onCancelar() : router.push(matricula ? rutas.matriculas.detalle(matricula.id) : rutas.matriculas.listado()))}
          disabled={guardando}
        >
          Cancelar
        </Boton>
        <Boton type="submit" cargando={guardando}>
          {matricula ? 'Guardar cambios' : registraPagoAhora ? 'Registrar matrícula y pago' : 'Registrar matrícula'}
        </Boton>
      </div>
    </form>
  );
}

/** Estados que la edición ofrece: una matrícula pagada solo puede anularse; anular exige `matriculas.anular`. */
function opcionesEstadoEdicion(matricula: MatriculaDetalle | undefined, puedeAnular: boolean): Record<string, string> {
  if (!matricula) return { pendiente: 'Pendiente' };
  const { estadoMatricula } = ETIQUETAS;
  const opciones: Record<string, string> = matricula.estado === 'pagada' ? { pagada: estadoMatricula.pagada } : { pendiente: estadoMatricula.pendiente };
  if (puedeAnular || matricula.estado === 'anulada') opciones.anulada = estadoMatricula.anulada;
  return opciones;
}

/** Precio y cupos del curso elegido, en vivo mientras se registra. */
function ResumenCurso({ precio, convocatoria, abiertas }: { precio: number | null; convocatoria: ConvocatoriaResumen | null; abiertas: number }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-border bg-muted/70 px-3.5 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <span className="text-muted-foreground">
          Precio: <strong className="font-semibold text-foreground tabular">{precio !== null ? moneda(deCentimos(precio)) : 'Por definir'}</strong>
        </span>
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <Users className="size-3.5 text-primary" aria-hidden="true" />
          Cupos:{' '}
          <strong className="font-semibold text-foreground tabular">
            {convocatoria ? `${convocatoria.cupos.disponibles} de ${convocatoria.cupos.maximos} (convocatoria)` : 'Sin convocatorias abiertas con cupo'}
          </strong>
        </span>
      </div>
      {abiertas > 0 ? <span className="text-xs font-medium text-primary">{plural(abiertas, 'convocatoria abierta', 'convocatorias abiertas')}</span> : null}
    </div>
  );
}

/** «Pago parcial» o «Pago completo», como tarjetas de opción (radio nativo, accesible por teclado). */
function ModalidadCobro({ valor, onCambiar }: { valor: string; onCambiar: (valor: string) => void }) {
  const idGrupo = useId();
  return (
    <>
      <div>
        <p id={idGrupo} className="text-sm font-semibold text-foreground">
          Situación de cobro inicial
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">Elige si el estudiante paga ahora una parte o el total del curso.</p>
      </div>
      <div role="radiogroup" aria-labelledby={idGrupo} className="grid gap-2.5 sm:grid-cols-2">
        {MODALIDADES_COBRO.map((opcion) => {
          const Icono = opcion.icono;
          const activa = valor === opcion.valor;
          return (
            <label
              key={opcion.valor}
              className={cn(
                'flex cursor-pointer flex-col gap-1 rounded-control border p-3 transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring',
                activa ? 'border-primary bg-primary-soft/70' : 'border-border bg-card hover:border-border-strong hover:bg-accent',
              )}
            >
              <input type="radio" name="modalidad_cobro" value={opcion.valor} checked={activa} onChange={() => onCambiar(opcion.valor)} className="sr-only" />
              <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Icono className={cn('size-4 shrink-0', activa ? 'text-primary' : 'text-muted-foreground')} aria-hidden="true" />
                {opcion.titulo}
              </span>
              <span className="text-xs leading-snug text-muted-foreground">{opcion.detalle}</span>
            </label>
          );
        })}
      </div>
    </>
  );
}
