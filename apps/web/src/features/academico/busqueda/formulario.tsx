import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { rutas } from '@/lib/panel/rutas';
import { MAXIMO_BUSQUEDA } from './grupos';

/** Formulario de la página «Buscar»: funciona sin JavaScript y lleva a `?q=`. Laravel filtra los resultados por permiso. */
export function FormularioBusqueda({ valor }: { valor: string }) {
  return (
    <form action={rutas.buscar()} method="get" role="search" className="flex gap-2">
      <label htmlFor="q-buscar" className="sr-only">
        Buscar por DNI, teléfono, nombre, código o número
      </label>
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          id="q-buscar"
          name="q"
          type="search"
          defaultValue={valor}
          maxLength={MAXIMO_BUSQUEDA}
          autoComplete="off"
          placeholder="DNI, teléfono, nombre, curso, convocatoria, certificado o N.º de operación"
          className="h-10 pl-9"
        />
      </div>
      <Button type="submit" size="lg">
        Buscar
      </Button>
    </form>
  );
}
