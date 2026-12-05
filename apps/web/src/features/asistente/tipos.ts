/** Respuesta de `GET compartido/asistente`: cada vista trae solo lo suyo. */

export type VistaAsistente = 'resumen' | 'conversaciones' | 'probar';

export interface Metricas {
  dias: number;
  consultas: number;
  conversaciones: number;
  respondidas: number;
  contingencia: number;
  /** Registros antiguos sin motor anotado: quedan fuera del porcentaje de respondidas. */
  sin_origen: number;
  /** Conversaciones que llegaron a cada etapa; `whatsapp` es `null` hasta que la base registre el clic. */
  etapas: { interesado: number; matricula: number; contacto: number; reclamos: number; whatsapp: number | null };
  /** Consultas que guardaron su tema: la base sobre la que se mide «sin dato». */
  con_tema: number;
  sin_dato: number;
  temas: { nombre: string; total: number }[];
  por_dia: { etiqueta: string; total: number }[];
  /** `null` mientras la base no tenga la columna de votos. */
  votos: { utiles: number; no_utiles: number } | null;
  separa_canal: boolean;
}

export interface Intercambio {
  id: number;
  hora_local: string;
  tema: string | null;
  respuesta: string;
  privacidad: boolean;
  contingencia: boolean;
  voto: 'up' | 'down' | null;
}

export interface Conversacion {
  clave: number;
  /** Código corto para distinguir visitantes; no identifica a nadie. */
  visitante: string;
  probador: boolean;
  ultima_local: string;
  total: number;
  temas: string[];
  etapas: string[];
  /** Hubo un bloqueo por datos personales; `contingencia` ya no lo incluye. */
  privacidad?: boolean;
  contingencia: boolean;
  /** Comienzo de la última respuesta: dice de qué trató sin abrir la conversación. */
  vista_previa: string;
  utiles: number;
  no_utiles: number;
  intercambios: Intercambio[];
}

export interface DatosAsistente {
  vista: VistaAsistente;
  horus_ai?: { habilitado: boolean };
  metricas?: Metricas;
  conversaciones?: Conversacion[];
  temas?: string[];
  con_votos?: boolean;
  con_whatsapp?: boolean;
  separa_canal?: boolean;
}
