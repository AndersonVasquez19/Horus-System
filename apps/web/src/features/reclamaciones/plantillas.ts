/**
 * Plantillas de texto de la gestión de reclamaciones. Solo dan estructura: la conclusión, el sustento y las medidas las
 * escribe quien responde, según cada caso.
 */
export interface PlantillaPropuesta {
  etiqueta: string;
  asunto: string;
  cuerpo: string;
}

export interface PlantillaRespuesta {
  etiqueta: string;
  texto: string;
}

export const PLANTILLAS_PROPUESTA: readonly PlantillaPropuesta[] = [
  {
    etiqueta: 'Reprogramación sin costo',
    asunto: 'Propuesta de solución · Reprogramación de matrícula',
    cuerpo: 'Estimado(a),\n\nEn atención a su solicitud, proponemos reprogramar su matrícula a la próxima convocatoria disponible sin costo adicional.\n\nAgradecemos confirmarnos su conformidad por este medio.',
  },
  {
    etiqueta: 'Devolución de pago',
    asunto: 'Propuesta de solución · Devolución de importe abonado',
    cuerpo: 'Estimado(a),\n\nTras revisar su caso, proponemos proceder con la devolución del importe correspondiente dentro de los próximos 5 días hábiles.\n\nSírvase confirmar su conformidad para completar el trámite.',
  },
];

export const PLANTILLAS_RESPUESTA: readonly PlantillaRespuesta[] = [
  {
    etiqueta: 'Estructura: se atiende el pedido',
    texto: 'Estimado(a),\n\nSobre su hoja de reclamación, tras revisar el caso informamos lo siguiente:\n\n1. Hechos revisados: [completar]\n2. Decisión y sustento: [completar]\n3. Medida que se aplicará y fecha: [completar]\n\nAtentamente,',
  },
  {
    etiqueta: 'Estructura: no se atiende el pedido',
    texto: 'Estimado(a),\n\nSobre su hoja de reclamación, tras revisar el caso informamos lo siguiente:\n\n1. Hechos revisados: [completar]\n2. Motivo por el que no se atiende el pedido, con su sustento: [completar]\n3. Otras alternativas, si las hay: [completar]\n\nAtentamente,',
  },
];
