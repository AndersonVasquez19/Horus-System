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
import { Insignia, type ColorInsignia } from '@/components/shared/ui/insignia';
import { Tabla } from '@/components/shared/ui/tabla';
import type { ImportacionEstudiantes } from '@/features/academico/tipos';

const MAX_BYTES = 1024 * 1024;
const ACCIONES: Record<string, { texto: string; color: ColorInsignia }> = {
  crear: { texto: 'Se creará', color: 'azul' },
  creado: { texto: 'Creado', color: 'verde' },
  omitir: { texto: 'Se omite', color: 'gris' },
  error: { texto: 'Error', color: 'rojo' },
};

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
    mostrar('exito', `${r.datos.data.resumen.creado ?? 0} estudiante(s) registrado(s).`);
    router.refresh();
  }

  const vista = resultado ?? analisis;
  const porCrear = analisis?.resumen.crear ?? 0;

  return (
    <div className="space-y-4">
      {error ? <Alerta tipo="error">{error}</Alerta> : null}

      {resultado ? (
        <Alerta tipo="exito">
          {resultado.resumen.creado ?? 0} creado(s), {resultado.resumen.omitir ?? 0} omitido(s) y {resultado.resumen.error ?? 0} con error.
        </Alerta>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-panel-border bg-panel-bg p-3">
            <p className="text-sm text-panel-text">1. Completa la planilla modelo.</p>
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
        <p className="text-sm text-panel-muted" role="status">
          {porCrear} fila(s) se crearán · {analisis.resumen.omitir ?? 0} ya registrada(s) · {analisis.resumen.error ?? 0} con error.
        </p>
      ) : null}

      {vista ? (
        <div className="max-h-80 overflow-auto">
          <Tabla plana titulo="Resultado fila por fila" columnas={['Fila', 'DNI', 'Estudiante', 'Acción', 'Detalle']}>
            {vista.filas.map((f) => {
              const accion = ACCIONES[f.accion] ?? { texto: f.accion, color: 'gris' as ColorInsignia };
              return (
                <tr key={f.fila}>
                  <td className="px-4 py-2 font-mono text-xs">{f.fila}</td>
                  <td className="px-4 py-2 font-mono text-xs">{f.dni || '—'}</td>
                  <td className="px-4 py-2 text-sm">{f.nombre || '—'}</td>
                  <td className="px-4 py-2"><Insignia color={accion.color}>{accion.texto}</Insignia></td>
                  <td className="px-4 py-2 text-xs text-panel-muted">{f.motivo ?? ''}</td>
                </tr>
              );
            })}
          </Tabla>
        </div>
      ) : null}

      <div className="pie-acciones">
        {resultado ? (
          <Boton onClick={onCerrar}>Cerrar</Boton>
        ) : (
          <>
            <Boton variante="secundario" onClick={onCerrar} disabled={cargando}>Cancelar</Boton>
            {analisis ? (
              <Boton cargando={cargando} disabled={porCrear === 0} onClick={() => void enviar(true)}>Registrar {porCrear} estudiante(s)</Boton>
            ) : (
              <Boton cargando={cargando} disabled={archivo === null} onClick={() => void enviar(false)}>Revisar planilla</Boton>
            )}
          </>
        )}
      </div>
    </div>
  );
}
