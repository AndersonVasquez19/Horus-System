import { ListChecks } from 'lucide-react';
import Link from 'next/link';
import { EstadoVacio } from '@/components/panel/estados-vista';
import { EtiquetaEstado } from '@/components/panel/etiqueta-estado';
import { Seccion } from '@/components/panel/seccion';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import { Button } from '@/components/ui/button';
import type { EstudianteDetalle } from '@/features/academico/tipos';
import { esPositivo, fecha, moneda, plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';

type Matricula = NonNullable<EstudianteDetalle['matriculas']>[number];

/** El cobro en texto: el estado de la matrícula ya lleva su propia etiqueta al lado. */
function Cobro({ matricula: m }: { matricula: Matricula }) {
  if (m.estado === 'anulada') return <span className="text-muted-foreground">—</span>;
  if (m.estado_cobro === 'pagada') return <span className="tabular">{m.pagado ? `Pagado ${moneda(m.pagado)}` : 'Pagado'}</span>;
  if (m.estado_cobro === 'parcial' || m.estado_cobro === 'pendiente') {
    return (
      <span className="tabular">
        <span className="font-medium text-warning-fg">{m.saldo ? `Debe ${moneda(m.saldo)}` : 'Pendiente'}</span>
        {esPositivo(m.pagado) ? <span className="block text-xs text-muted-foreground">Pagado {moneda(m.pagado)}</span> : null}
      </span>
    );
  }
  return <span className="text-muted-foreground">Sin cobro registrado</span>;
}

const COLUMNAS: readonly ColumnaTabla<Matricula>[] = [
  {
    id: 'curso',
    cabecera: 'Curso y convocatoria',
    principal: true,
    celda: (m) => (
      <div className="min-w-0">
        <Link href={rutas.matriculas.detalle(m.id)} className="font-medium text-foreground hover:text-primary">
          {m.curso?.nombre ?? 'Curso no disponible'}
        </Link>
        <p className="mt-0.5 text-xs text-muted-foreground">
          <span className="font-panel-mono tabular">#{m.id}</span>
          {m.curso ? <span className="font-panel-mono"> · {m.curso.codigo}</span> : null}
          {' · '}
          {m.convocatoria ? (
            <Link href={rutas.convocatorias.detalle(m.convocatoria.identificador)} className="font-panel-mono text-primary hover:underline">
              {m.convocatoria.codigo}
            </Link>
          ) : (
            'Sin convocatoria'
          )}
        </p>
      </div>
    ),
  },
  { id: 'fecha', cabecera: 'Fecha', celda: (m) => <span className="whitespace-nowrap text-muted-foreground tabular">{fecha(m.fecha)}</span> },
  { id: 'estado', cabecera: 'Estado', celda: (m) => <EtiquetaEstado dominio="matricula" valor={m.estado} /> },
];

const COLUMNA_COBRO: ColumnaTabla<Matricula> = { id: 'cobro', cabecera: 'Cobro', celda: (m) => <Cobro matricula={m} /> };

/** Pestaña «Matrículas»: todas las del estudiante, incluidas las anuladas. */
export function MatriculasEstudiante({ estudiante, matriculas }: { estudiante: EstudianteDetalle; matriculas: Matricula[] }) {
  // Sin `pagos.ver` Laravel no envía el cobro: la columna no existe.
  const conCobro = matriculas.some((m) => m.estado_cobro !== undefined);
  const puedeMatricularse = !estudiante.eliminado && estudiante.estado === 'activo';

  return (
    <Seccion
      id="estudiante-matriculas"
      titulo="Matrículas"
      descripcion={`${plural(matriculas.length, 'matrícula')} en total, incluidas las anuladas.`}
      acciones={
        matriculas.length > 0 ? (
          <Button asChild variant="outline" size="sm">
            <Link href={rutas.matriculas.listado({ busqueda: estudiante.dni })}>
              <ListChecks aria-hidden="true" /> Ver en Matrículas
            </Link>
          </Button>
        ) : null
      }
      sinRelleno
    >
      {matriculas.length === 0 ? (
        <EstadoVacio
          integrado
          titulo="Este estudiante todavía no tiene matrículas"
          texto={
            puedeMatricularse
              ? 'Puedes matricularlo desde el menú ⋯ de su fila en Estudiantes o desde Matrículas.'
              : 'Solo se puede matricular a un estudiante activo y no eliminado.'
          }
        />
      ) : (
        <div className="border-t border-border">
          <TablaDatos
            plana
            titulo={`Matrículas de ${estudiante.nombres} ${estudiante.apellidos}`}
            columnas={conCobro ? [...COLUMNAS, COLUMNA_COBRO] : COLUMNAS}
            filas={matriculas}
            clave={(m) => m.id}
            anchoMinimo="40rem"
          />
        </div>
      )}
    </Seccion>
  );
}
