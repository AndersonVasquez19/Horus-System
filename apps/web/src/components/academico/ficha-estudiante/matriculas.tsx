import { BookOpen, ListChecks } from 'lucide-react';
import Link from 'next/link';
import { BloqueFicha, CLASE_ENLACE_BOTON, VacioFicha } from '@/components/shared/ficha/bloque';
import { BotonesGrupoWhatsApp } from '@/components/shared/ui/acciones-contacto';
import { Insignia, colorEstado } from '@/components/shared/ui/insignia';
import { Tabla } from '@/components/shared/ui/tabla';
import type { EstudianteDetalle } from '@/features/academico/tipos';
import { etiqueta, fecha, moneda, numero } from '@/lib/panel/formato';

type Matricula = NonNullable<EstudianteDetalle['matriculas']>[number];

/** El cobro en texto: el estado de la matrícula ya lleva su propia insignia al lado. */
function Cobro({ matricula }: { matricula: Matricula }) {
  if (matricula.estado === 'anulada') return <span className="text-panel-muted">—</span>;
  if (matricula.estado_cobro === 'pagada') {
    return <span className="tabular-nums text-panel-text">{matricula.pagado ? `Pagado ${moneda(matricula.pagado)}` : 'Pagado'}</span>;
  }
  if (matricula.estado_cobro === 'parcial' || matricula.estado_cobro === 'pendiente') {
    return (
      <>
        <span className="font-semibold tabular-nums text-amber-800">{matricula.saldo ? `Debe ${moneda(matricula.saldo)}` : 'Pendiente'}</span>
        {matricula.pagado && Number(matricula.pagado) > 0 ? <span className="block text-xs tabular-nums text-panel-muted">Pagado {moneda(matricula.pagado)}</span> : null}
      </>
    );
  }
  return <span className="text-panel-muted">Sin cobro registrado</span>;
}

/**
 * Pestaña «Matrículas»: todas las del estudiante, incluidas las anuladas, a todo el ancho. En el celular no caben cuatro
 * columnas, así que fecha, estado y cobro pasan debajo del curso.
 */
export function MatriculasEstudiante({ estudiante, matriculas }: { estudiante: EstudianteDetalle; matriculas: Matricula[] }) {
  const nombre = `${estudiante.nombres} ${estudiante.apellidos}`;
  // Sin `pagos.ver` Laravel no envía el cobro: la columna no existe.
  const conCobro = matriculas.some((m) => m.estado_cobro !== undefined);

  return (
    <BloqueFicha
      id="estudiante-matriculas"
      titulo="Matrículas"
      descripcion={`${numero(matriculas.length)} en total, incluidas las anuladas.`}
      acciones={
        matriculas.length > 0 ? (
          <Link href={`/admin/academico/matriculas?busqueda=${encodeURIComponent(estudiante.dni)}`} className={CLASE_ENLACE_BOTON}>
            <ListChecks className="h-4 w-4" aria-hidden="true" /> Ver en Matrículas
          </Link>
        ) : null
      }
      sinRelleno
    >
      {matriculas.length === 0 ? (
        <VacioFicha
          icono={<BookOpen className="h-6 w-6" aria-hidden="true" />}
          titulo="Este estudiante todavía no tiene matrículas"
          texto={
            !estudiante.eliminado && estudiante.estado === 'activo'
              ? 'Para inscribirlo usa el botón «Matricular», arriba.'
              : 'Solo se puede matricular a un estudiante activo y no eliminado.'
          }
        />
      ) : (
        <Tabla plana ajustada titulo={`Matrículas de ${nombre}`} columnas={['Curso y edición', ...['Fecha', 'Estado', ...(conCobro ? ['Cobro'] : [])].map((texto) => ({ texto, clase: 'max-sm:hidden' }))]}>
          {matriculas.map((matricula) => (
            <tr key={matricula.id} className="align-top hover:bg-academico-50/50">
              <td className="px-5 py-3.5">
                <Link href={`/admin/academico/matriculas/${matricula.id}`} className="font-semibold text-academico-700 hover:underline">
                  {matricula.curso?.nombre ?? 'Curso no disponible'}
                </Link>
                <p className="mt-0.5 text-xs text-panel-muted">
                  Matrícula #{matricula.id}
                  {matricula.curso ? ` · ${matricula.curso.codigo}` : ''}
                  {matricula.convocatoria ? (
                    <>
                      {' · '}
                      <Link href={`/admin/academico/convocatorias/${matricula.convocatoria.identificador}`} className="hover:text-academico-700 hover:underline">
                        Edición {matricula.convocatoria.codigo}
                      </Link>
                    </>
                  ) : ' · Sin edición'}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:hidden">
                  <Insignia color={colorEstado(matricula.estado)}>{etiqueta('estadoMatricula', matricula.estado)}</Insignia>
                  <span className="text-xs text-panel-muted">{fecha(matricula.fecha)}</span>
                  {conCobro && matricula.estado !== 'anulada' ? <span><Cobro matricula={matricula} /></span> : null}
                </div>
                {matricula.curso?.enlace_grupo_whatsapp ? (
                  <div className="mt-2"><BotonesGrupoWhatsApp enlace={matricula.curso.enlace_grupo_whatsapp} compacto /></div>
                ) : null}
              </td>
              <td className="whitespace-nowrap px-5 py-3.5 text-panel-muted max-sm:hidden">{fecha(matricula.fecha)}</td>
              <td className="px-5 py-3.5 max-sm:hidden">
                <Insignia color={colorEstado(matricula.estado)}>{etiqueta('estadoMatricula', matricula.estado)}</Insignia>
              </td>
              {conCobro ? <td className="whitespace-nowrap px-5 py-3.5 text-sm max-sm:hidden"><Cobro matricula={matricula} /></td> : null}
            </tr>
          ))}
        </Tabla>
      )}
    </BloqueFicha>
  );
}
