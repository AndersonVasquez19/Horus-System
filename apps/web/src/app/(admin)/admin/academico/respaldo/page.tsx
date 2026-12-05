import { History, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { CabeceraPagina } from '@/components/panel/cabecera-pagina';
import { EstadoError, EstadoProhibido } from '@/components/panel/estados-vista';
import { Seccion } from '@/components/panel/seccion';
import { Alerta } from '@/components/shared/ui/alerta';
import { Skeleton } from '@/components/ui/skeleton';
import { CopiasBaseDatos } from '@/features/respaldo/copias';
import { ExportarDatos } from '@/features/respaldo/exportar';
import { EstadoGeneralSalud, SaludSistema } from '@/features/respaldo/salud';
import type { DatosCopias, RegistroExportacion, ResumenSalud, SeccionRespaldo } from '@/features/respaldo/tipos';
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';
import { consultarPanel } from '@/lib/panel/api-servidor';
import { plural } from '@/lib/panel/formato';
import { rutas } from '@/lib/panel/rutas';

export const metadata = { title: 'Exportar datos' };

const RESTAURAR = [
  { etiqueta: 'Estudiantes desactivados', href: rutas.estudiantes.listado({ eliminados: '1' }) },
  { etiqueta: 'Cursos archivados', href: rutas.cursos.listado({ eliminados: '1' }) },
  { etiqueta: 'Matrículas eliminadas', href: rutas.matriculas.listado({ eliminados: '1' }) },
];

export default function RespaldoPage() {
  return (
    <>
      <CabeceraPagina titulo="Exportar datos" descripcion="Un ZIP con hojas CSV agrupadas por área, con el conteo real de registros y filtro por fechas." />
      <Suspense fallback={<Skeleton className="h-96 rounded-card" aria-label="Cargando la exportación" />}>
        <Contenido />
      </Suspense>
    </>
  );
}

async function Contenido() {
  const resultado = await consultarPanel<{ data: { contenido: SeccionRespaldo[]; historial?: RegistroExportacion[]; aviso: string } }>('compartido/respaldo', rutas.respaldo);
  if (resultado.estado === 'prohibido') return <EstadoProhibido volver={rutas.inicio} />;
  if (resultado.estado !== 'ok') return <EstadoError texto="Inténtalo de nuevo en unos minutos." />;

  const { contenido, historial = [], aviso } = resultado.datos.data;
  const secciones = contenido.filter((s) => RECLAMACIONES_EN_PANEL || s.clave !== 'reclamaciones');

  return (
    <div className="space-y-6">
      <Alerta tipo="aviso" titulo="No es una copia de seguridad restaurable">
        {aviso} Para una copia completa de PostgreSQL que permita restaurar todo el servidor, solicítala al equipo técnico.
      </Alerta>

      <div className="grid items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ExportarDatos secciones={secciones} />
        </div>
        <div className="min-w-0 space-y-6">
          <Suspense fallback={<Skeleton className="h-48 rounded-card" aria-label="Cargando el estado del sistema" />}>
            <Operacion />
          </Suspense>
          <Historial historial={historial} />
          <Seccion id="titulo-recuperar" titulo="¿Necesitas restaurar un registro?" descripcion="Recupera elementos desactivados o eliminados sin tocar la base de datos.">
            <ul className="space-y-1">
              {RESTAURAR.map((r) => (
                <li key={r.href}>
                  <Link href={r.href} className="flex min-h-10 items-center gap-2 rounded-control px-2 text-sm font-medium text-foreground hover:bg-accent hover:text-primary">
                    <RotateCcw className="size-4 text-muted-foreground" aria-hidden="true" />
                    {r.etiqueta}
                  </Link>
                </li>
              ))}
            </ul>
          </Seccion>
        </div>
      </div>
    </div>
  );
}

/**
 * Salud del sistema y copias de la base de datos. Ambos recursos exigen `respaldo.exportar` en Laravel: quien no lo
 * tiene (p. ej. el coordinador, que sí ve la exportación de tablas) no ve estas secciones.
 */
async function Operacion() {
  const [salud, copias] = await Promise.all([
    consultarPanel<{ data: ResumenSalud }>('compartido/salud', rutas.respaldo),
    consultarPanel<{ data: DatosCopias }>('compartido/respaldo/copias', rutas.respaldo),
  ]);
  if (salud.estado === 'prohibido' || copias.estado === 'prohibido') return null;

  return (
    <>
      <Seccion
        id="titulo-salud"
        titulo="Salud del sistema"
        descripcion="Estado al abrir esta página."
        acciones={salud.estado === 'ok' ? <EstadoGeneralSalud resumen={salud.datos.data} /> : undefined}
      >
        {salud.estado === 'ok' ? (
          <SaludSistema resumen={salud.datos.data} />
        ) : (
          <p className="text-sm text-muted-foreground">No se pudo consultar la salud del sistema. Inténtalo de nuevo en unos minutos.</p>
        )}
      </Seccion>
      <Seccion id="titulo-copias" titulo="Copias de la base de datos" descripcion="Respaldos locales con suma de verificación.">
        {copias.estado === 'ok' ? (
          <CopiasBaseDatos datos={copias.datos.data} />
        ) : (
          <p className="text-sm text-muted-foreground">No se pudieron consultar las copias. Inténtalo de nuevo en unos minutos.</p>
        )}
      </Seccion>
    </>
  );
}

function Historial({ historial }: { historial: readonly RegistroExportacion[] }) {
  return (
    <Seccion id="titulo-ultimas-exportaciones" titulo="Últimas exportaciones" descripcion="Descargas ZIP recientes.">
      {historial.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no se ha descargado ninguna exportación.</p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {historial.map((h) => (
            <li key={h.id} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
              <History className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-medium text-foreground">{h.usuario}</p>
                <p className="text-xs text-muted-foreground tabular">
                  {h.fecha_local}
                  {h.tablas !== null ? ` · ${plural(h.tablas, 'tabla')}` : ''}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Seccion>
  );
}
