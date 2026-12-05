'use client';

import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { atajosPaleta } from '@/lib/panel/navegacion';
import { ESPERA_BUSQUEDA_MS } from '@/lib/panel/reglas';
import { useSesionPanel } from '@/components/shared/sesion-panel-contexto';
import { useOperacionPanel } from '@/components/shared/use-operacion-panel';
import { ErrorConsulta } from '@/components/panel/proveedor-consultas';
import { Button } from '@/components/ui/button';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { agruparResultados, MINIMO_BUSQUEDA, type GruposBusqueda } from '@/features/academico/busqueda/grupos';
import { ICONOS_NAVEGACION } from './iconos';

/** El valor, una vez que deja de cambiar durante `ms`. */
function useValorAsentado<T>(valor: T, ms: number): T {
  const [asentado, setAsentado] = useState(valor);
  useEffect(() => {
    const id = setTimeout(() => setAsentado(valor), ms);
    return () => clearTimeout(id);
  }, [valor, ms]);
  return asentado;
}

const suscribirNada = () => () => {};
/** «⌘» en Apple, «Ctrl» en el resto. En el servidor se pinta «Ctrl» y se corrige al hidratar. */
function useTeclaModificadora(): string {
  return useSyncExternalStore(
    suscribirNada,
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'),
    () => 'Ctrl',
  );
}

/**
 * Paleta de comandos (`Ctrl + K` / `⌘ + K`): ir a cualquier sección permitida y buscar estudiantes, matrículas,
 * cursos, convocatorias, pagos, certificados y reclamaciones. La búsqueda va por TanStack Query: caché por término,
 * sin carreras entre respuestas y sin repetir la consulta al volver a un término reciente.
 */
export function PaletaComandos() {
  const router = useRouter();
  const { permisos } = useSesionPanel();
  const { ejecutar } = useOperacionPanel();
  const tecla = useTeclaModificadora();
  const [abierta, setAbierta] = useState(false);
  const [consulta, setConsulta] = useState('');
  const termino = useValorAsentado(consulta.trim(), ESPERA_BUSQUEDA_MS);
  const buscar = abierta && termino.length >= MINIMO_BUSQUEDA;

  useEffect(() => {
    function alPulsar(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAbierta((v) => !v);
      }
    }
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, []);

  const busqueda = useQuery({
    queryKey: ['panel', 'busqueda', termino],
    enabled: buscar,
    queryFn: async () => {
      const r = await ejecutar<{ data: { grupos: GruposBusqueda } }>(`academico/busqueda?q=${encodeURIComponent(termino)}`, 'GET');
      if (!r.ok) throw new ErrorConsulta(r.error.message, r.estado);
      return agruparResultados(r.datos.data.grupos, termino);
    },
  });

  function cambiarApertura(valor: boolean) {
    setAbierta(valor);
    if (!valor) setConsulta('');
  }

  function ir(href: string) {
    cambiarApertura(false);
    router.push(href);
  }

  const filtro = consulta.trim().toLocaleLowerCase('es');
  const atajos = atajosPaleta(permisos).filter((a) => filtro === '' || `${a.etiqueta} ${a.palabras ?? ''}`.toLocaleLowerCase('es').includes(filtro));
  const resultados = buscar ? (busqueda.data ?? []) : [];
  const esperando = consulta.trim().length >= MINIMO_BUSQUEDA && (termino !== consulta.trim() || busqueda.isFetching);

  return (
    <>
      <Button
        variant="outline"
        onClick={() => setAbierta(true)}
        aria-haspopup="dialog"
        className="h-9 gap-2 px-2.5 font-normal text-muted-foreground max-sm:size-9 max-sm:px-0 sm:w-56 sm:justify-start lg:w-72"
      >
        <Search aria-hidden="true" />
        <span className="max-sm:sr-only">Buscar…</span>
        <kbd className="ml-auto hidden rounded-sm border border-border bg-muted px-1.5 font-panel-mono text-micro leading-5 text-muted-foreground sm:inline">
          {`${tecla} K`}
        </kbd>
      </Button>

      <CommandDialog
        open={abierta}
        onOpenChange={cambiarApertura}
        title="Buscador del panel"
        description="Ve a una sección o busca por DNI, nombre, teléfono, código o número de operación."
        commandProps={{ shouldFilter: false, loop: true }}
      >
        <CommandInput
          value={consulta}
          onValueChange={setConsulta}
          maxLength={100}
          aria-label="Buscar en el panel"
          placeholder="Buscar por DNI, nombre, teléfono, código o ir a una sección…"
        />
        <CommandList className="max-h-[min(60vh,28rem)]">
          {atajos.length > 0 ? (
            <CommandGroup heading="Ir a">
              {atajos.map((a) => {
                const Icono = ICONOS_NAVEGACION[a.icono];
                return (
                  <CommandItem key={a.id} value={`ir-${a.id}`} onSelect={() => ir(a.href)}>
                    <Icono aria-hidden="true" />
                    {a.etiqueta}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ) : null}

          {resultados.map((grupo) => (
            <CommandGroup key={grupo.titulo} heading={grupo.titulo}>
              {grupo.items.map((r) => (
                <CommandItem key={r.clave} value={r.clave} onSelect={() => ir(r.href)} className="flex-col items-start gap-0">
                  <span className="truncate font-medium text-foreground">{r.texto}</span>
                  {r.detalle ? <span className="truncate text-xs text-muted-foreground">{r.detalle}</span> : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}

          <div aria-live="polite" className="px-4 empty:hidden">
            {esperando ? <p className="py-3 text-sm text-muted-foreground">Buscando…</p> : null}
            {busqueda.isError && buscar ? <p className="py-3 text-sm text-danger-fg">{busqueda.error.message}</p> : null}
          </div>

          {!esperando && !busqueda.isError && atajos.length === 0 && resultados.length === 0 ? (
            <CommandEmpty>{consulta.trim().length < MINIMO_BUSQUEDA ? 'Escribe al menos dos caracteres.' : `Sin resultados para «${consulta.trim()}».`}</CommandEmpty>
          ) : null}
        </CommandList>
      </CommandDialog>
    </>
  );
}
