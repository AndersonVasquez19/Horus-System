import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { ResumenAcademico } from '@/features/academico/tipos';
import { Seccion } from '@/components/panel/seccion';
import { RECLAMACIONES_EN_PANEL } from '@/lib/funciones';
import type { Tono } from '@/lib/panel/estados';
import { numero, plural } from '@/lib/panel/formato';
import { SATISFACCION_ALERTA_PCT } from '@/lib/panel/reglas';
import { rutas } from '@/lib/panel/rutas';
import { cn } from '@/lib/utils';
import { PUNTO_TONO } from '@/components/panel/etiqueta-estado';

interface Pendiente {
  id: string;
  titulo: string;
  detalle: string;
  /** Cifra destacada a la derecha. */
  cifra: string;
  tono: Tono;
  href: string;
}


/** Lo que alguien tiene que resolver hoy, ordenado de más a menos urgente. Solo aparece lo que tiene algo pendiente. */
function pendientes(datos: ResumenAcademico): Pendiente[] {
  const a = datos.acciones ?? {};
  const sg = datos.seguimiento ?? {};
  const sat = datos.academico?.satisfaccion;
  const lista: Pendiente[] = [];

  if (RECLAMACIONES_EN_PANEL && a.reclamaciones) {
    const { vencidas, vencen_hoy: hoy, por_vencer: pronto } = a.reclamaciones;
    if (vencidas + hoy + pronto > 0) {
      lista.push({
        id: 'reclamaciones',
        titulo: 'Plazos de reclamaciones',
        detalle: [vencidas > 0 && plural(vencidas, 'vencida'), hoy > 0 && `${numero(hoy)} vencen hoy`, pronto > 0 && `${numero(pronto)} por vencer`].filter(Boolean).join(' · '),
        cifra: numero(vencidas + hoy + pronto),
        tono: vencidas + hoy > 0 ? 'peligro' : 'aviso',
        href: rutas.reclamaciones.listado({ estado: 'abierto' }),
      });
    }
  }
  if ((sg.aprobaciones_pendientes ?? 0) > 0) {
    lista.push({
      id: 'aprobaciones',
      titulo: 'Aprobaciones pendientes',
      detalle: 'Solicitudes que esperan una decisión.',
      cifra: numero(sg.aprobaciones_pendientes),
      tono: 'aviso',
      href: rutas.aprobaciones(),
    });
  }
  if (a.ediciones && a.ediciones.por_cerrar + a.ediciones.por_iniciar > 0) {
    lista.push({
      id: 'convocatorias',
      titulo: 'Convocatorias por atender',
      detalle: [
        a.ediciones.por_cerrar > 0 && `${numero(a.ediciones.por_cerrar)} por cerrar`,
        a.ediciones.por_iniciar > 0 && `${numero(a.ediciones.por_iniciar)} por iniciar`,
        a.ediciones.lista_por_cerrar.length > 0 && a.ediciones.lista_por_cerrar.map((e) => e.codigo).join(', '),
      ]
        .filter(Boolean)
        .join(' · '),
      cifra: numero(a.ediciones.por_cerrar + a.ediciones.por_iniciar),
      tono: 'info',
      href: rutas.convocatorias.listado(),
    });
  }
  if (sat && sat.felices_pct !== null && sat.felices_pct < SATISFACCION_ALERTA_PCT) {
    lista.push({
      id: 'satisfaccion',
      titulo: 'Satisfacción baja (90 días)',
      detalle: `${numero(sat.respondidas)} de ${numero(sat.emitidas)} encuestas respondidas.`,
      cifra: `${numero(sat.felices_pct)} %`,
      tono: 'peligro',
      href: rutas.convocatorias.listado(),
    });
  }
  return lista;
}

/** Bandeja de pendientes del tablero. Sin pendientes no ocupa espacio. */
export function PendientesTablero({ datos }: { datos: ResumenAcademico }) {
  const lista = pendientes(datos);
  if (lista.length === 0) return null;
  return (
    <Seccion id="titulo-pendientes" titulo="Requiere atención" sinRelleno>
      <ul className="divide-y divide-border border-t border-border">
        {lista.map((p) => (
          <li key={p.id}>
            <Link href={p.href} className="group flex items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-accent">
              <span className={cn('size-2 shrink-0 rounded-full', PUNTO_TONO[p.tono])} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">{p.titulo}</span>
                {p.detalle ? <span className="block truncate text-xs text-muted-foreground">{p.detalle}</span> : null}
              </span>
              <span className="text-sm font-semibold text-foreground tabular">{p.cifra}</span>
              <ChevronRight className="size-4 shrink-0 text-subtle-foreground transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Seccion>
  );
}
