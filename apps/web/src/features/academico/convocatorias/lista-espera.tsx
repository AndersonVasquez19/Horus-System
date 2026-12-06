'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { esTextoSeguro } from '@/lib/panel/validacion';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { Campo } from '@/components/shared/ui/campo';
import { DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import { SelectorRemoto, type OpcionRemota } from '@/components/shared/ui/selector-remoto';
import { BotonesContacto } from '@/components/panel/botones-contacto';
import { TablaDatos } from '@/components/panel/tabla-datos';
import type { ListaEsperaVista } from '@/features/academico/tipos';
import { rutas } from '@/lib/panel/rutas';

/**
 * Lista de espera de la convocatoria: quién espera y en qué orden. Solo se puede anotar a alguien si la convocatoria está llena; cuando se libera un
 * cupo se matricula por el flujo normal (la lista no reserva cupos). Agregar y quitar exigen `matriculas.crear`.
 */
export function PanelListaEspera({ convocatoria, datos }: { convocatoria: string; datos: ListaEsperaVista }) {
  const puede = usePuede('matriculas.crear');
  const router = useRouter();
  const { ejecutar } = useOperacionPanel();
  const { mostrar } = useAvisos();
  const [estudiante, setEstudiante] = useState<OpcionRemota | null>(null);
  const [nota, setNota] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const buscar = useCallback(
    async (texto: string): Promise<OpcionRemota[] | null> => {
      const parametros = new URLSearchParams({ contexto: 'crear' });
      if (texto) parametros.set('q', texto);
      const r = await ejecutar<{ data: OpcionRemota[] }>(`academico/matriculas/opciones/estudiantes?${parametros}`);
      return r.ok ? r.datos.data : null;
    },
    [ejecutar],
  );

  async function agregar() {
    if (estudiante === null) {
      setError('Selecciona el estudiante.');
      return;
    }
    if (nota.trim() !== '' && !esTextoSeguro(nota)) {
      setError('La nota contiene caracteres no permitidos.');
      return;
    }
    setOcupado(true);
    setError(null);
    const r = await ejecutar(`academico/convocatorias/${convocatoria}/lista-espera`, 'POST', { estudiante_id: estudiante.id, ...(nota.trim() ? { nota: nota.trim() } : {}) });
    setOcupado(false);
    if (!r.ok) {
      setError(r.error.message);
      return;
    }
    setEstudiante(null);
    setNota('');
    mostrar('exito', 'Estudiante agregado a la lista de espera.');
    router.refresh();
  }

  const [porQuitar, setPorQuitar] = useState<{ identificador: string; nombre: string } | null>(null);

  async function quitar(identificador: string) {
    setOcupado(true);
    const r = await ejecutar(`academico/convocatorias/${convocatoria}/lista-espera/${identificador}`, 'DELETE');
    setOcupado(false);
    setPorQuitar(null);
    if (!r.ok) {
      mostrar('error', r.error.message);
      return;
    }
    mostrar('exito', 'La persona salió de la lista de espera.');
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {datos.hay_cupo && datos.total > 0 ? (
        <Alerta tipo="aviso">
          Hay {datos.cupos_disponibles} cupo(s) libre(s) y {datos.total} persona(s) esperando. Matricula primero a quien está en la posición 1.
        </Alerta>
      ) : null}
      {datos.total === 0 ? (
        <p className="text-sm text-muted-foreground">Nadie espera cupo en esta convocatoria.</p>
      ) : (
        <TablaDatos
          titulo="Lista de espera"
          plana
          filas={datos.items}
          clave={(e) => e.identificador}
          columnas={[
            { id: 'posicion', cabecera: '#', celda: (e) => <span className="font-panel-mono text-sm tabular">{e.posicion}</span> },
            {
              id: 'estudiante',
              cabecera: 'Estudiante',
              principal: true,
              celda: (e) =>
                e.estudiante ? (
                  <>
                    <Link href={rutas.estudiantes.detalle(e.estudiante.id)} className="font-medium text-foreground hover:text-primary hover:underline">
                      {e.estudiante.nombre}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      DNI <span className="font-panel-mono tabular">{e.estudiante.dni}</span>
                    </div>
                  </>
                ) : (
                  '—'
                ),
            },
            { id: 'nota', cabecera: 'Nota', celda: (e) => <span className="text-muted-foreground">{e.nota ?? '—'}</span> },
            {
              id: 'acciones',
              cabecera: 'Acciones',
              alinear: 'derecha',
              celda: (e) => (
                <div className="flex items-center justify-end gap-2">
                  {e.estudiante ? <BotonesContacto compacto telefono={e.estudiante.telefono} email={null} /> : null}
                  {puede ? (
                    <Boton variante="secundario" disabled={ocupado} onClick={() => setPorQuitar({ identificador: e.identificador, nombre: e.estudiante?.nombre ?? 'esta persona' })}>
                      Quitar
                    </Boton>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      )}

      {puede ? (
        datos.hay_cupo || !datos.admite_matriculas ? (
          <p className="text-sm text-muted-foreground">
            {datos.admite_matriculas ? 'La convocatoria tiene cupos libres: matricula directamente.' : 'La convocatoria no admite matrículas (está en borrador, cerrada o cancelada), así que no recibe lista de espera.'}
          </p>
        ) : (
          <div className="space-y-3 rounded-card border border-border p-4">
            <h3 className="text-sm font-semibold">Agregar a la lista de espera</h3>
            {error ? <Alerta tipo="error">{error}</Alerta> : null}
            <SelectorRemoto etiqueta="Estudiante" valor={estudiante} onCambiar={setEstudiante} buscar={buscar} marcador="Busca por DNI, nombres o apellidos" />
            <Campo etiqueta="Nota (opcional)" maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} ayuda="Por ejemplo, horario que prefiere." />
            <Boton cargando={ocupado} onClick={() => void agregar()}>Agregar</Boton>
          </div>
        )
      ) : null}
      <DialogoConfirmacion
        abierto={porQuitar !== null}
        titulo="Quitar de la lista de espera"
        texto={`¿Quitar a ${porQuitar?.nombre ?? 'esta persona'} de la lista de espera? Perderá su posición en la cola.`}
        confirmar="Quitar"
        peligro
        cargando={ocupado}
        onConfirmar={() => { if (porQuitar) void quitar(porQuitar.identificador); }}
        onCerrar={() => setPorQuitar(null)}
      />
    </div>
  );
}
