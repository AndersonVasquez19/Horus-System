'use client';

import { Download, FileSpreadsheet } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { CampoArchivo } from '@/components/shared/ui/campo';
import { Dialogo } from '@/components/shared/ui/dialogo';
import { EtiquetaTono } from '@/components/panel/etiqueta-estado';
import { TablaDatos, type ColumnaTabla } from '@/components/panel/tabla-datos';
import type { ImportacionEstudiantes } from '@/features/academico/tipos';
import type { Tono } from '@/lib/panel/estados';
import { plural } from '@/lib/panel/formato';

const MAX_BYTES = 1024 * 1024;
const ACCIONES: Record<string, { texto: string; tono: Tono }> = {
  crear: { texto: 'Se creará', tono: 'info' },
  creado: { texto: 'Creado', tono: 'exito' },
  omitir: { texto: 'Se omite', tono: 'neutro' },
  error: { texto: 'Error', tono: 'peligro' },
};

type FilaImportacion = ImportacionEstudiantes['filas'][number];

const COLUMNAS: readonly ColumnaTabla<FilaImportacion>[] = [
  { id: 'fila', cabecera: 'Fila', celda: (f) => <span className="font-panel-mono text-xs tabular">{f.fila}</span> },
  { id: 'dni', cabecera: 'DNI', celda: (f) => <span className="font-panel-mono text-xs">{f.dni || '—'}</span> },
  { id: 'estudiante', cabecera: 'Estudiante', principal: true, celda: (f) => f.nombre || '—' },
  {
    id: 'accion',
    cabecera: 'Acción',
    celda: (f) => {
      const accion = ACCIONES[f.accion] ?? { texto: f.accion, tono: 'neutro' as const };
      return <EtiquetaTono tono={accion.tono} texto={accion.texto} />;
    },
  },
  { id: 'detalle', cabecera: 'Detalle', celda: (f) => <span className="text-xs text-muted-foreground">{f.motivo ?? ''}</span> },
];

/** Botón «Importar Excel»: plantilla → vista previa → confirmación. Exige `estudiantes.importar`. */
export function BotonImportarEstudiantes() {
  const puede = usePuede('estudiantes.importar');
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  if (!puede) return null;

  return (
    <>
      <Boton variante="secundario" icono={<FileSpreadsheet className="h-4 w-4" aria-hidden="true" />} onClick={() => setAbierto(true)}>
        Importar Excel
      </Boton>
      <Dialogo
        abierto={abierto}
        lado="centro"
        ancho="xl"
        titulo="Importar estudiantes"
        descripcion="Descarga la planilla, complétala, revisa la vista previa y confirma. Nada se guarda hasta confirmar."
        onCerrar={() => setAbierto(false)}
        bloqueado={ocupado}
      >
        {abierto ? <Formulario onOcupado={setOcupado} onCerrar={() => setAbierto(false)} /> : null}
      </Dialogo>
    </>
  );
}

function Formulario({ onOcupado, onCerrar }: { onOcupado: (valor: boolean) => void; onCerrar: () => void }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { descargar, subir } = useOperacionPanel();
  const [archivo, setArchivo] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analisis, setAnalisis] = useState<ImportacionEstudiantes | null>(null);
  const [resultado, setResultado] = useState<ImportacionEstudiantes | null>(null);
  const [cargando, setCargando] = useState(false);

  function cambiarOcupado(valor: boolean) {
    setCargando(valor);
    onOcupado(valor);
  }

  async function enviar(confirmacion: boolean) {
    setError(null);
    if (archivo === null) {
      setError('Adjunta la planilla Excel (.xlsx).');
      return;
    }
    if (!archivo.name.toLowerCase().endsWith('.xlsx')) {
      setError('La planilla debe tener extensión .xlsx.');
      return;
    }
    if (archivo.size > MAX_BYTES) {
      setError('La planilla debe pesar hasta 1 MB.');
      return;
    }
    const datos = new FormData();
    datos.append('archivo', archivo);
    if (confirmacion) datos.append('huella', analisis?.huella ?? '');

    cambiarOcupado(true);
    const r = await subir<{ data: ImportacionEstudiantes }>(confirmacion ? 'academico/estudiantes/importar' : 'academico/estudiantes/importar/vista-previa', datos);
    cambiarOcupado(false);
    if (!r.ok) {
      setAnalisis(null);
      setError(r.error.errors?.archivo?.[0] ?? r.error.errors?.huella?.[0] ?? r.error.message);
      return;
    }
    if (!confirmacion) {
      setAnalisis(r.datos.data);
      return;
    }
    setResultado(r.datos.data);
    const creados = r.datos.data.resumen.creado ?? 0;
    mostrar('exito', `${plural(creados, 'estudiante registrado', 'estudiantes registrados')}.`);
    router.refresh();
  }

  const vista = resultado ?? analisis;
  const porCrear = analisis?.resumen.crear ?? 0;

  return (
    <div className="space-y-4">
      {error ? <Alerta tipo="error">{error}</Alerta> : null}

      {resultado ? (
        <Alerta tipo="exito">
          {plural(resultado.resumen.creado ?? 0, 'creado')}, {plural(resultado.resumen.omitir ?? 0, 'omitido')} y {plural(resultado.resumen.error ?? 0, 'fila', 'filas')} con error.
        </Alerta>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-border bg-muted/60 p-3">
            <p className="text-sm text-foreground">1. Completa la planilla modelo.</p>
            <Boton
              variante="secundario"
              disabled={cargando}
              icono={<Download className="h-4 w-4" aria-hidden="true" />}
              onClick={async () => {
                if (cargando) return;
                setCargando(true);
                const r = await descargar('academico/estudiantes/importar/plantilla', 'GET');
                setCargando(false);
                mostrar(r.ok ? 'exito' : 'error', r.ok ? 'Planilla modelo descargada.' : r.error.message);
              }}
            >
              Descargar planilla
            </Boton>
          </div>
          <CampoArchivo
            etiqueta="2. Planilla completada (.xlsx)"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onArchivo={(elegido) => {
              setArchivo(elegido);
              setAnalisis(null);
              setError(null);
            }}
            ayuda="Obligatorias: dni, nombres y apellidos. Hasta 1000 filas y 1 MB. Un DNI ya registrado no se modifica."
          />
        </>
      )}

      {analisis && !resultado ? (
        <p className="text-sm text-muted-foreground" role="status">
          {plural(porCrear, 'estudiante nuevo', 'estudiantes nuevos')} · {plural(analisis.resumen.omitir ?? 0, 'ya registrado', 'ya registrados')} · {plural(analisis.resumen.error ?? 0, 'fila', 'filas')} con error.
        </p>
      ) : null}

      {vista ? (
        <div className="max-h-80 overflow-auto rounded-card border border-border">
          <TablaDatos plana titulo="Resultado fila por fila" columnas={COLUMNAS} filas={vista.filas} clave={(f) => f.fila} anchoMinimo="36rem" />
        </div>
      ) : null}

      <div className="pie-acciones">
        {resultado ? (
          <Boton onClick={onCerrar}>Cerrar</Boton>
        ) : (
          <>
            <Boton variante="secundario" onClick={onCerrar} disabled={cargando}>Cancelar</Boton>
            {analisis ? (
              <Boton cargando={cargando} disabled={porCrear === 0} onClick={() => void enviar(true)}>Registrar {plural(porCrear, 'estudiante')}</Boton>
            ) : (
              <Boton cargando={cargando} disabled={archivo === null} onClick={() => void enviar(false)}>Revisar planilla</Boton>
            )}
          </>
        )}
      </div>
    </div>
  );
}
