import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { DatoPublicado, Ficha, Horarios } from '@/lib/chat-comparacion';
import { sinComillas } from '@/lib/chat-formato';

/** Presentaciones de las respuestas con formato fijo. Solo muestran lo que los analizadores leyeron del texto. */

export function DatosPublicados({ datos, className = '' }: { datos: readonly DatoPublicado[]; className?: string }) {
  if (datos.length === 0) return null;
  return (
    <dl className={`hc-compare-data ${className}`}>
      {datos.map((dato) => (
        <div key={dato.etiqueta}>
          <dt>{dato.etiqueta}</dt>
          <dd>{dato.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Resumen, datos y temario de una ficha: igual dentro de la tarjeta o sin ella. */
export function CuerpoFicha({ ficha, resumen }: { ficha: Ficha; resumen: string }) {
  return (
    <>
      {resumen !== '' && <p>{sinComillas(resumen)}</p>}
      <DatosPublicados datos={ficha.datos} className="hc-compare-card-data" />
      {ficha.temario !== null && (
        <div className="hc-syllabus">
          <h4>Temario</h4>
          <p>{ficha.temario}</p>
        </div>
      )}
    </>
  );
}

/** Ficha de un curso cuando la respuesta no trae su tarjeta. */
export function FichaCurso({ ficha }: { ficha: Ficha }) {
  return (
    <div className="hc-ficha">
      <h3>{ficha.titulo}</h3>
      <CuerpoFicha ficha={ficha} resumen={ficha.resumen} />
    </div>
  );
}

export function ListaCursos({
  titulos,
  pie,
  ocupado,
  alElegir,
}: {
  titulos: readonly string[];
  pie: string;
  ocupado: boolean;
  alElegir: (titulo: string) => void;
}) {
  return (
    <div className="hc-answer">
      <p>Cursos y capacitaciones vigentes:</p>
      <ul className="hc-rows" aria-label="Cursos vigentes">
        {titulos.map((titulo) => (
          <li key={titulo}>
            <button type="button" className="hc-row" disabled={ocupado} onClick={() => alElegir(titulo)}>
              <span>{titulo}</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <p className="hc-note">{sinComillas(pie)}</p>
    </div>
  );
}

export function FilasHorario({ horarios }: { horarios: Horarios }) {
  return (
    <div className="hc-answer">
      {horarios.antes.map((linea, i) => (
        <p key={i}>{sinComillas(linea)}</p>
      ))}
      <ul className="hc-rows" aria-label="Horarios de los cursos">
        {horarios.filas.map((fila, i) => (
          <li key={i} className="hc-schedule">
            <h3>{fila.titulo}</h3>
            <DatosPublicados datos={fila.datos} />
            {fila.nota !== null && <p className="hc-note">{sinComillas(fila.nota)}</p>}
          </li>
        ))}
      </ul>
      {horarios.despues.map((linea, i) => (
        <p key={i}>{sinComillas(linea)}</p>
      ))}
    </div>
  );
}
