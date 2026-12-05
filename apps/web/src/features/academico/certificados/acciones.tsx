'use client';

import { Ban, FileDown, Mail } from 'lucide-react';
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
 * Menú ⋯ de una fila de certificado: descargar el PDF, enviarlo por correo, copiar el código y anular (al final).
 * Con `soloLectura` (ficha del estudiante) solo quedan la descarga y la copia.
 */
export function MenuFilaCertificado({ certificado, soloLectura = false }: { certificado: Certificado; soloLectura?: boolean }) {
  const { identificador, codigo } = certificado;
  const router = useRouter();
  const { mostrar } = useAvisos();
  const { ejecutar, descargar } = useOperacionPanel();
  const permisoAnular = usePuede('certificados.anular');
  const permisoEmitir = usePuede('certificados.emitir');
  const vigente = certificado.estado !== 'anulado' && !soloLectura;

  const [descargando, setDescargando] = useState(false);
  const [confirmarCorreo, setConfirmarCorreo] = useState(false);
  const [enviandoCorreo, setEnviandoCorreo] = useState(false);
  const [anulando, setAnulando] = useState(false);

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

  const elementos: ElementoMenuFila[] = [
    { tipo: 'accion', etiqueta: 'Descargar PDF', icono: FileDown, onClick: () => void bajarPdf() },
    ...(vigente && permisoEmitir ? [{ tipo: 'accion' as const, etiqueta: 'Enviar por correo', icono: Mail, onClick: () => setConfirmarCorreo(true) }] : []),
    { tipo: 'copiar', etiqueta: 'Copiar código', valor: codigo, aviso: `Código ${codigo} copiado.` },
    ...(vigente && permisoAnular ? [{ tipo: 'accion' as const, etiqueta: 'Anular', icono: Ban, peligro: true, onClick: () => setAnulando(true) }] : []),
  ];

  return (
    <>
      <MenuFila etiqueta={`Más acciones para certificado ${codigo}`} elementos={elementos} cargando={descargando} />
      <DialogoConfirmacion
        abierto={confirmarCorreo}
        titulo="Enviar certificado por correo"
        texto={`¿Enviar el certificado ${codigo} al correo registrado del estudiante?`}
        confirmar="Enviar correo"
        cargando={enviandoCorreo}
        onConfirmar={() => void enviarCorreo()}
        onCerrar={() => setConfirmarCorreo(false)}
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
          etiqueta="Motivo de anulación"
          rows={3}
          required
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
