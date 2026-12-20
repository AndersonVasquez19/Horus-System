'use client';

import { Ban, FileDown, Mail, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MenuFila, type ElementoMenuFila } from '@/components/panel/menu-fila';
import { usePuede } from '@/components/shared/sesion-panel-contexto';
import { useFormularioPanel } from '@/components/shared/use-formulario-panel';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { Alerta } from '@/components/shared/ui/alerta';
import { useAvisos } from '@/components/shared/ui/avisos';
import { Boton } from '@/components/shared/ui/boton';
import { CampoArea } from '@/components/shared/ui/campo';
import { Dialogo, DialogoConfirmacion } from '@/components/shared/ui/dialogo';
import type { CertificadoResumen } from '@/features/academico/tipos';
import { LONGITUD } from '@/lib/panel/reglas';
import { esquemaAnulacion } from './esquemas';

type Certificado = Pick<CertificadoResumen, 'identificador' | 'codigo' | 'estado'>;

const recurso = (identificador: string) => `academico/certificados/${encodeURIComponent(identificador)}`;

/**
 * Menú ⋯ de una fila de certificado: descargar el PDF, enviarlo por correo, copiar el código y, al final, anular (vigente)
 * o eliminar (anulado).
 */
export function MenuFilaCertificado({ certificado }: { certificado: Certificado }) {
  const { identificador, codigo } = certificado;
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar, descargar } = useOperacionPanel();
  const permisoAnular = usePuede('certificados.anular');
  const permisoEmitir = usePuede('certificados.emitir');
  const vigente = certificado.estado !== 'anulado';

  const [descargando, setDescargando] = useState(false);
  const [confirmarCorreo, setConfirmarCorreo] = useState(false);
  const [enviandoCorreo, setEnviandoCorreo] = useState(false);
  const [anulando, setAnulando] = useState(false);
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const [borrando, setBorrando] = useState(false);

  async function bajarPdf() {
    setDescargando(true);
    const r = await descargar(`${recurso(identificador)}/pdf`, 'GET');
    setDescargando(false);
    if (!r.ok) mostrar('error', r.error.message);
  }

  async function enviarCorreo() {
    setEnviandoCorreo(true);
    const r = await ejecutar<{ message?: string }>(`${recurso(identificador)}/enviar-correo`, 'POST');
    setEnviandoCorreo(false);
    setConfirmarCorreo(false);
    mostrar(r.ok ? 'exito' : 'error', r.ok ? (r.datos?.message ?? 'El certificado se enviará por correo.') : r.error.message);
    if (r.ok) router.refresh();
  }

  async function eliminar() {
    setBorrando(true);
    const r = await ejecutar<{ message: string }>(recurso(identificador), 'DELETE');
    setBorrando(false);
    setConfirmarBorrado(false);
    mostrar(r.ok ? 'exito' : 'error', r.ok ? r.datos.message : r.error.message);
    if (r.ok) router.refresh();
  }

  const elementos: ElementoMenuFila[] = [
    { tipo: 'accion', etiqueta: 'Descargar PDF', icono: FileDown, onClick: () => void bajarPdf() },
    ...(permisoEmitir ? [{ tipo: 'accion' as const, etiqueta: vigente ? 'Enviar por correo' : 'Reenviar aviso de anulación', icono: Mail, onClick: () => setConfirmarCorreo(true) }] : []),
    { tipo: 'copiar', etiqueta: 'Copiar código', valor: codigo, aviso: `Código ${codigo} copiado.` },
    ...(vigente && permisoAnular ? [{ tipo: 'accion' as const, etiqueta: 'Anular', icono: Ban, peligro: true, onClick: () => setAnulando(true) }] : []),
    ...(!vigente && permisoAnular ? [{ tipo: 'accion' as const, etiqueta: 'Eliminar', icono: Trash2, peligro: true, onClick: () => setConfirmarBorrado(true) }] : []),
  ];

  return (
    <>
      <MenuFila etiqueta={`Más acciones para certificado ${codigo}`} elementos={elementos} cargando={descargando} />
      <DialogoConfirmacion
        abierto={confirmarCorreo}
        titulo={vigente ? 'Enviar certificado por correo' : 'Reenviar aviso de anulación'}
        texto={vigente ? `¿Enviar el certificado ${codigo} al correo registrado del estudiante?` : `¿Enviar el certificado anulado ${codigo} al correo registrado del estudiante?`}
        confirmar="Enviar correo"
        cargando={enviandoCorreo}
        onConfirmar={() => void enviarCorreo()}
        onCerrar={() => setConfirmarCorreo(false)}
      />
      <DialogoConfirmacion
        abierto={confirmarBorrado}
        titulo={`¿Eliminar el certificado ${codigo}?`}
        texto="Se borrará para siempre y su código dejará de aparecer en la verificación pública."
        confirmar="Eliminar"
        peligro
        cargando={borrando}
        onConfirmar={() => void eliminar()}
        onCerrar={() => setConfirmarBorrado(false)}
      />
      {anulando ? <DialogoAnularCertificado certificado={certificado} onCerrar={() => setAnulando(false)} /> : null}
    </>
  );
}

function DialogoAnularCertificado({ certificado, onCerrar }: { certificado: Certificado; onCerrar: () => void }) {
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar } = useOperacionPanel();
  const [ocupado, setOcupado] = useState(false);
  const f = useFormularioPanel({
    esquema: esquemaAnulacion,
    valores: { motivo: '' },
    onOcupado: setOcupado,
    enviar: (d) => ejecutar<{ message?: string }>(`${recurso(certificado.identificador)}/anular`, 'POST', { motivo: d.motivo }),
    onExito: (r) => {
      onCerrar();
      mostrar('exito', r?.message || `Certificado ${certificado.codigo} anulado.`);
      router.refresh();
    },
  });

  return (
    <Dialogo
      abierto
      onCerrar={onCerrar}
      bloqueado={ocupado}
      titulo={`Anular certificado ${certificado.codigo}`}
      descripcion="La anulación queda registrada en auditoría y el código pasará a figurar como inválido en la verificación pública."
    >
      <form onSubmit={f.enviar} noValidate className="space-y-4">
        {f.errorGeneral ? <Alerta tipo="error">{f.errorGeneral}</Alerta> : null}
        <CampoArea
          etiqueta="Motivo de anulación (opcional)"
          rows={3}
          maxLength={LONGITUD.motivoCertificado.max}
          placeholder="Ejemplo: error en el nombre del estudiante o en el curso."
          {...f.registro('motivo')}
          error={f.error('motivo')}
        />
        <div className="pie-acciones">
          <Boton variante="secundario" type="button" onClick={onCerrar} disabled={f.guardando}>
            Cancelar
          </Boton>
          <Boton variante="peligro" type="submit" cargando={f.guardando}>
            Anular certificado
          </Boton>
        </div>
      </form>
    </Dialogo>
  );
}
