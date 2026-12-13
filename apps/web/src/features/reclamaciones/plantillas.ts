/**
 * Plantillas de texto de la gestión de reclamaciones. Solo dan estructura: la conclusión, el sustento y las medidas las
 * escribe quien responde, según cada caso.
 */
export interface PlantillaRespuesta {
  etiqueta: string;
  texto: string;
}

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
