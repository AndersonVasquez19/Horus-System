import { Portada } from '@/components/home/portada';
import { Presentacion } from '@/components/home/presentacion';
import { AreasFormacion } from '@/components/home/areas-formacion';
import { CursosInicio } from '@/components/home/cursos-inicio';
import { ConveniosSection } from '@/components/home/convenios-section';
import { ScheduleLocation } from '@/components/layout/schedule-location';
import { CierreInicio } from '@/components/home/cierre-inicio';

/**
 * Página de inicio (rediseño «Tejido cajamarquino», 04/12/2026; consolidada el 05/12/2026). Recorrido: conocer a
 * Horus, elegir un área o un curso y escribir para inscribirse. Solo oferta educativa: los servicios tecnológicos siguen ocultos
 * (`TECNOLOGIAS_VISIBLES`).
 */
export default function HomePage() {
  return (
    <>
      <Portada />
      <Presentacion />
      <AreasFormacion />
      <CursosInicio />
      <ConveniosSection />
      <ScheduleLocation />
      <CierreInicio />
    </>
  );
}
