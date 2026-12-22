<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { router } from '@inertiajs/vue3';
import { useQuery } from '@tanstack/vue-query';
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle } from 'reka-ui';
import {
  Search, Users, BookOpen, CalendarRange, ClipboardList, Award, BarChart3,
  BookMarked, ShieldCheck, FileClock, CornerDownLeft, Loader2,
} from 'lucide-vue-next';
import { apiJson } from '@/lib/api';
import { useSesionStore } from '@/stores/sesion';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ 'update:open': [value: boolean] }>();

const sesion = useSesionStore();
const query = ref('');
const activeIndex = ref(0);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      query.value = '';
      activeIndex.value = 0;
    }
  }
);

const { data: resultados, isFetching } = useQuery({
  queryKey: ['busqueda-global', query],
  queryFn: () =>
    apiJson<Record<string, Array<{ titulo: string; subtitulo: string; url: string }>>>(
      `/api/v1/busqueda?q=${encodeURIComponent(query.value)}`
    ),
  enabled: computed(() => props.open && query.value.trim().length >= 2),
});

interface FlatItem {
  grupo: string;
  titulo: string;
  subtitulo: string;
  url: string;
  icon: typeof Search;
}

const accesosRapidos = computed<FlatItem[]>(() =>
  [
    { grupo: 'Accesos rápidos', titulo: 'Estudiantes', subtitulo: 'Buscar o registrar', url: '/admin/estudiantes', icon: Users, show: sesion.puede('estudiantes.ver') },
    { grupo: 'Accesos rápidos', titulo: 'Cursos', subtitulo: 'Catálogo y publicación', url: '/admin/cursos', icon: BookOpen, show: sesion.puede('cursos.ver') },
    { grupo: 'Accesos rápidos', titulo: 'Convocatorias', subtitulo: 'Ediciones y cupos', url: '/admin/convocatorias', icon: CalendarRange, show: sesion.puede('convocatorias.ver') },
    { grupo: 'Accesos rápidos', titulo: 'Matrículas', subtitulo: 'Pagos y constancias', url: '/admin/matriculas', icon: ClipboardList, show: sesion.puede('matriculas.ver') },
    { grupo: 'Accesos rápidos', titulo: 'Certificados', subtitulo: 'Emisión y QR', url: '/admin/certificados', icon: Award, show: sesion.puede('certificados.ver') },
    { grupo: 'Accesos rápidos', titulo: 'Reportes', subtitulo: 'Excel y PDF', url: '/admin/reportes', icon: BarChart3, show: sesion.puede('reportes.ver') },
    { grupo: 'Accesos rápidos', titulo: 'Reclamaciones', subtitulo: 'Libro virtual', url: '/admin/reclamaciones', icon: BookMarked, show: sesion.puede('reclamaciones.ver') },
    { grupo: 'Accesos rápidos', titulo: 'Roles y permisos', subtitulo: 'Matriz RBAC', url: '/admin/roles', icon: ShieldCheck, show: sesion.puede('roles.ver') },
    { grupo: 'Accesos rápidos', titulo: 'Auditoría', subtitulo: 'Trazabilidad', url: '/admin/auditoria', icon: FileClock, show: sesion.puede('auditoria.ver') },
  ].filter((i) => i.show)
);

const grupoMeta: Record<string, { label: string; icon: typeof Search }> = {
  estudiantes: { label: 'Estudiantes', icon: Users },
  cursos: { label: 'Cursos', icon: BookOpen },
  convocatorias: { label: 'Convocatorias', icon: CalendarRange },
  matriculas: { label: 'Matrículas', icon: ClipboardList },
};

const flatItems = computed<FlatItem[]>(() => {
  if (query.value.trim().length < 2) {
    return accesosRapidos.value;
  }
  const items: FlatItem[] = [];
  if (resultados.value) {
    for (const [key, list] of Object.entries(resultados.value)) {
      const meta = grupoMeta[key] || { label: key, icon: Search };
      for (const r of list) {
        items.push({ grupo: meta.label, titulo: r.titulo, subtitulo: r.subtitulo, url: r.url, icon: meta.icon });
      }
    }
  }
  return items;
});

watch(flatItems, () => {
  activeIndex.value = 0;
});

const ir = (url: string) => {
  emit('update:open', false);
  router.visit(url);
};

const onKeyDown = (e: KeyboardEvent) => {
  if (flatItems.value.length === 0) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % flatItems.value.length;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + flatItems.value.length) % flatItems.value.length;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const target = flatItems.value[activeIndex.value];
    if (target) ir(target.url);
  }
};
</script>

<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay class="panel-overlay fixed inset-0 z-[80] bg-[#0f1b2d]/40 backdrop-blur-[1px]" />
      <DialogContent
        class="panel-popover fixed left-1/2 top-[14%] z-[80] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-[14px] border border-border bg-card shadow-float focus:outline-none"
      >
        <DialogTitle class="sr-only">Paleta de comandos y búsqueda global</DialogTitle>
        <div class="flex items-center gap-2.5 border-b border-border px-4">
          <Loader2 v-if="isFetching" class="h-4 w-4 shrink-0 animate-spin text-primary" />
          <Search v-else class="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            v-model="query"
            type="text"
            placeholder="Buscar estudiante, curso, convocatoria, matrícula o navegar..."
            class="h-12 w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
            autofocus
            @keydown="onKeyDown"
          />
          <kbd class="hidden sm:inline rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">ESC</kbd>
        </div>

        <div class="panel-scroll max-h-80 overflow-y-auto p-2">
          <p v-if="query.trim().length >= 2 && !isFetching && flatItems.length === 0" class="py-10 text-center text-xs text-muted-foreground">
            No encontramos resultados para «{{ query }}».
          </p>

          <template v-else>
            <template v-for="(item, idx) in flatItems" :key="`${item.grupo}-${item.url}-${idx}`">
              <p
                v-if="idx === 0 || flatItems[idx - 1].grupo !== item.grupo"
                class="px-3 pb-1 pt-2.5 first:pt-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-subtle-foreground"
              >
                {{ item.grupo }}
              </p>
              <button
                type="button"
                :class="[
                  'flex w-full items-center justify-between gap-3 rounded-[8px] px-3 py-2 text-left text-sm transition-colors cursor-pointer',
                  idx === activeIndex ? 'bg-primary-soft text-primary' : 'text-foreground hover:bg-accent',
                ]"
                @mouseenter="activeIndex = idx"
                @click="ir(item.url)"
              >
                <span class="flex items-center gap-2.5 min-w-0">
                  <component :is="item.icon" class="h-4 w-4 shrink-0 opacity-70" />
                  <span class="truncate font-medium">{{ item.titulo }}</span>
                </span>
                <span class="flex items-center gap-2 shrink-0 text-xs text-muted-foreground">
                  <span class="hidden sm:inline">{{ item.subtitulo }}</span>
                  <CornerDownLeft v-if="idx === activeIndex" class="h-3.5 w-3.5 text-primary" />
                </span>
              </button>
            </template>
          </template>
        </div>

        <div class="flex items-center justify-between border-t border-border bg-muted/40 px-4 py-2 text-[11px] text-subtle-foreground">
          <span>Usa ↑ ↓ para moverte y Enter para abrir</span>
          <span class="font-mono">⌘K</span>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
