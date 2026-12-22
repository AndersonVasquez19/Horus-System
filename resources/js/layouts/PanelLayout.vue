<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { Link, router, usePage } from '@inertiajs/vue3';
import { useQuery, useQueryClient } from '@tanstack/vue-query';
import { TooltipProvider } from 'reka-ui';
import {
  LayoutDashboard, Users, BookOpen, CalendarRange, ClipboardList, Award, BarChart3,
  BookMarked, Mail, ShieldCheck, UserCog, FileClock, Bell, User, Search,
  PanelLeftClose, PanelLeftOpen, LogOut, Menu, ExternalLink, CheckCheck, ChevronDown,
} from 'lucide-vue-next';
import { Toaster, toast } from 'vue-sonner';
import Avatar from '@/components/ui/Avatar.vue';
import DropdownMenu, { type MenuItem } from '@/components/ui/DropdownMenu.vue';
import Popover from '@/components/ui/Popover.vue';
import Sheet from '@/components/ui/Sheet.vue';
import Tooltip from '@/components/ui/Tooltip.vue';
import Tabs from '@/components/ui/Tabs.vue';
import TabsList from '@/components/ui/TabsList.vue';
import TabsTrigger from '@/components/ui/TabsTrigger.vue';
import TabsContent from '@/components/ui/TabsContent.vue';
import CommandPalette from '@/components/panel/CommandPalette.vue';
import { useSesionStore } from '@/stores/sesion';
import { useUiStore } from '@/stores/ui';
import { apiJson } from '@/lib/api';
import type { SharedProps } from '@/types';

const page = usePage<SharedProps>();
const sesion = useSesionStore();
const ui = useUiStore();
const queryClient = useQueryClient();

const campanaAbierta = ref(false);
const tabNotif = ref('sin-leer');

watch(
  () => page.props.flash,
  (flash) => {
    if (flash?.success) toast.success(flash.success);
    if (flash?.error) toast.error(flash.error);
    if (flash?.info) toast.info(flash.info);
  },
  { deep: true, immediate: true }
);

const grupos = computed(() => [
  {
    titulo: 'Resumen',
    items: [
      { label: 'Tablero', href: '/admin', icon: LayoutDashboard, show: true },
    ],
  },
  {
    titulo: 'Operación académica',
    items: [
      { label: 'Estudiantes', href: '/admin/estudiantes', icon: Users, show: sesion.puede('estudiantes.ver') },
      { label: 'Cursos', href: '/admin/cursos', icon: BookOpen, show: sesion.puede('cursos.ver') },
      { label: 'Convocatorias', href: '/admin/convocatorias', icon: CalendarRange, show: sesion.puede('convocatorias.ver') },
      { label: 'Matrículas', href: '/admin/matriculas', icon: ClipboardList, show: sesion.puede('matriculas.ver') },
      { label: 'Certificados', href: '/admin/certificados', icon: Award, show: sesion.puede('certificados.ver') },
      { label: 'Reportes', href: '/admin/reportes', icon: BarChart3, show: sesion.puede('reportes.ver') },
    ].filter((i) => i.show),
  },
  {
    titulo: 'Atención y control',
    items: [
      { label: 'Reclamaciones', href: '/admin/reclamaciones', icon: BookMarked, show: sesion.puede('reclamaciones.ver') },
      { label: 'Mensajes', href: '/admin/mensajes', icon: Mail, show: sesion.puede('reclamaciones.ver') },
      { label: 'Usuarios', href: '/admin/usuarios', icon: UserCog, show: sesion.puede('usuarios.ver') },
      { label: 'Roles y permisos', href: '/admin/roles', icon: ShieldCheck, show: sesion.puede('roles.ver') },
      { label: 'Auditoría', href: '/admin/auditoria', icon: FileClock, show: sesion.puede('auditoria.ver') },
    ].filter((i) => i.show),
  },
].filter((g) => g.items.length > 0));

const activo = (href: string) => {
  const path = page.url.split('?')[0];
  if (href === '/admin') return path === '/admin';
  return path.startsWith(href);
};

// Micro-consulta Sanctum + TanStack Vue Query para campana de notificaciones
const { data: notifData } = useQuery({
  queryKey: ['notificaciones-recientes'],
  queryFn: () =>
    apiJson<{ items: Array<{ id: number; titulo: string; mensaje: string; enlace: string | null; leida: boolean }> }>(
      '/api/v1/notificaciones/recientes'
    ),
  refetchInterval: 60_000,
});

const todasNotif = computed(() => notifData.value?.items ?? []);
const noLeidas = computed(() => todasNotif.value.filter((n) => !n.leida));
const sinLeer = computed(() => noLeidas.value.length);

const marcarTodasLeidas = () => {
  router.post('/admin/notificaciones/leer-todas', {}, {
    preserveScroll: true,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notificaciones-recientes'] });
    },
  });
};

const cerrarSesion = () => {
  router.post('/logout');
};

const userRoleLabel = computed(() => sesion.user?.roles?.[0] || 'Personal');

const menuUsuario = computed<MenuItem[]>(() => [
  { label: 'Mi perfil', icon: User, onSelect: () => router.visit('/admin/perfil') },
  { label: 'Ver web pública', icon: ExternalLink, href: '/' },
  { label: 'Cerrar sesión', icon: LogOut, destructive: true, separatorBefore: true, onSelect: cerrarSesion },
]);

const onKeyDown = (e: KeyboardEvent) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    ui.paletaAbierta = !ui.paletaAbierta;
  }
};

onMounted(() => window.addEventListener('keydown', onKeyDown));
onUnmounted(() => window.removeEventListener('keydown', onKeyDown));
</script>

<template>
  <TooltipProvider>
    <div class="min-h-screen flex bg-background text-foreground">
      <Toaster position="top-right" rich-colors close-button />

      <!-- Sidebar escritorio -->
      <aside
        :class="[
          'hidden lg:flex flex-col shrink-0 bg-sidebar border-r border-sidebar-border transition-[width] duration-200 sticky top-0 h-screen',
          ui.sidebarPlegada ? 'w-[68px]' : 'w-64',
        ]"
      >
        <div class="h-14 flex items-center justify-between px-3 border-b border-sidebar-border/80 shrink-0">
          <Link href="/admin" class="flex items-center gap-2.5 min-w-0">
            <img
              src="/images/index/logos/logo-horus.png"
              alt="Horus Group"
              class="h-8 w-8 rounded-[7px] bg-white p-0.5 shadow-card object-contain shrink-0 ring-1 ring-border/70"
            />
            <div v-if="!ui.sidebarPlegada" class="min-w-0 leading-tight">
              <p class="text-sm font-semibold text-foreground truncate">Horus Group</p>
              <p class="text-[10px] font-medium uppercase tracking-[0.06em] text-sidebar-group">Panel académico</p>
            </div>
          </Link>
          <Tooltip v-if="!ui.sidebarPlegada" text="Plegar menú" side="right">
            <button
              type="button"
              class="p-1.5 rounded-[7px] text-sidebar-icon hover:bg-sidebar-hover hover:text-foreground cursor-pointer transition-colors"
              aria-label="Plegar menú"
              @click="ui.toggleSidebar"
            >
              <PanelLeftClose class="h-4 w-4" />
            </button>
          </Tooltip>
        </div>

        <nav class="panel-scroll flex-1 overflow-y-auto p-2.5 space-y-5" aria-label="Navegación del panel">
          <div v-for="grupo in grupos" :key="grupo.titulo" class="space-y-0.5">
            <p
              v-if="!ui.sidebarPlegada"
              class="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-sidebar-group/90"
            >
              {{ grupo.titulo }}
            </p>
            <Tooltip
              v-for="item in grupo.items"
              :key="item.href"
              :text="item.label"
              :disabled="!ui.sidebarPlegada"
              side="right"
            >
              <Link
                :href="item.href"
                :class="[
                  'relative flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[13.5px] transition-all',
                  activo(item.href)
                    ? 'bg-card text-primary font-medium shadow-card ring-1 ring-border/80 before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r before:bg-primary'
                    : 'text-sidebar-text hover:bg-sidebar-hover/80 hover:text-foreground',
                  ui.sidebarPlegada ? 'justify-center px-0 before:hidden' : '',
                ]"
              >
                <component :is="item.icon" :class="['h-4 w-4 shrink-0', activo(item.href) ? 'text-primary' : 'text-sidebar-icon']" />
                <span v-if="!ui.sidebarPlegada" class="truncate">{{ item.label }}</span>
              </Link>
            </Tooltip>
          </div>
        </nav>

        <div class="p-2.5 border-t border-sidebar-border/80 space-y-1 shrink-0">
          <button
            v-if="ui.sidebarPlegada"
            type="button"
            class="w-full flex items-center justify-center rounded-[8px] p-2 text-sidebar-icon hover:bg-sidebar-hover hover:text-foreground cursor-pointer"
            aria-label="Expandir menú"
            @click="ui.toggleSidebar"
          >
            <PanelLeftOpen class="h-4 w-4" />
          </button>
          <div v-else class="flex items-center gap-2.5 rounded-[9px] bg-card/65 border border-sidebar-border/80 px-2.5 py-2">
            <Avatar :name="sesion.user?.name || 'U'" size="sm" />
            <div class="min-w-0 flex-1 leading-tight">
              <p class="truncate text-xs font-semibold text-foreground">{{ sesion.user?.name }}</p>
              <p class="truncate text-[11px] capitalize text-subtle-foreground">{{ userRoleLabel }}</p>
            </div>
          </div>
        </div>
      </aside>

      <!-- Drawer móvil Reka UI Sheet -->
      <Sheet
        v-model:open="ui.sidebarMovilAbierta"
        side="left"
        title="Horus Group"
        description="Panel académico"
        width-class="max-w-[280px]"
      >
        <nav class="space-y-5" aria-label="Navegación móvil">
          <div v-for="grupo in grupos" :key="grupo.titulo" class="space-y-0.5">
            <p class="px-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-sidebar-group">{{ grupo.titulo }}</p>
            <Link
              v-for="item in grupo.items"
              :key="item.href"
              :href="item.href"
              :class="[
                'flex items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-sm transition-colors',
                activo(item.href) ? 'bg-primary-soft text-primary font-medium' : 'text-foreground hover:bg-accent',
              ]"
              @click="ui.sidebarMovilAbierta = false"
            >
              <component :is="item.icon" class="h-4 w-4" />
              <span>{{ item.label }}</span>
            </Link>
          </div>
        </nav>
        <template #footer>
          <button
            type="button"
            class="w-full flex items-center justify-center gap-2 rounded-[8px] border border-border-strong bg-card px-3 py-2 text-sm font-medium text-danger-fg hover:bg-danger-bg cursor-pointer"
            @click="cerrarSesion"
          >
            <LogOut class="h-4 w-4" /> Cerrar sesión
          </button>
        </template>
      </Sheet>

      <!-- Columna principal -->
      <div class="flex-1 flex flex-col min-w-0">
        <header class="sticky top-0 z-30 h-14 bg-card/95 backdrop-blur border-b border-border px-4 lg:px-6 flex items-center justify-between gap-4">
          <div class="flex items-center gap-3 min-w-0">
            <button
              type="button"
              class="lg:hidden p-1.5 rounded-[8px] text-muted-foreground hover:bg-accent cursor-pointer"
              aria-label="Abrir navegación"
              @click="ui.sidebarMovilAbierta = true"
            >
              <Menu class="h-5 w-5" />
            </button>

            <button
              type="button"
              class="flex items-center gap-2 rounded-[9px] border border-border-strong/90 bg-background/80 px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:border-border-strong w-44 sm:w-80 cursor-pointer transition-colors"
              @click="ui.paletaAbierta = true"
            >
              <Search class="h-4 w-4 shrink-0" />
              <span class="truncate flex-1 text-left">Buscar o navegar...</span>
              <kbd class="hidden sm:inline rounded border border-border bg-card px-1.5 py-0.5 text-[10px] font-mono text-subtle-foreground">⌘K</kbd>
            </button>
          </div>

          <div class="flex items-center gap-2">
            <!-- Centro de notificaciones (Popover + Tabs) -->
            <Popover v-model:open="campanaAbierta" class="w-80 sm:w-96 p-0 overflow-hidden">
              <template #trigger>
                <button
                  type="button"
                  class="relative p-2 rounded-[8px] text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer transition-colors"
                  aria-label="Notificaciones"
                >
                  <Bell class="h-4 w-4" />
                  <span
                    v-if="sinLeer > 0"
                    class="absolute right-1 top-1 h-4 min-w-4 rounded-full bg-primary px-1 text-[10px] font-semibold text-white flex items-center justify-center tabular"
                  >
                    {{ sinLeer }}
                  </span>
                </button>
              </template>

              <div class="flex items-center justify-between border-b border-border px-4 py-3">
                <span class="text-sm font-semibold text-foreground">Notificaciones</span>
                <button
                  v-if="sinLeer > 0"
                  type="button"
                  class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                  @click="marcarTodasLeidas"
                >
                  <CheckCheck class="h-3.5 w-3.5" /> Marcar leídas
                </button>
              </div>

              <Tabs v-model="tabNotif" class="p-3">
                <TabsList class="w-full grid grid-cols-2">
                  <TabsTrigger value="sin-leer">Sin leer ({{ sinLeer }})</TabsTrigger>
                  <TabsTrigger value="todas">Todas ({{ todasNotif.length }})</TabsTrigger>
                </TabsList>

                <TabsContent value="sin-leer" class="mt-2">
                  <div v-if="noLeidas.length === 0" class="py-6 text-center text-xs text-muted-foreground">
                    Estás al día. No hay avisos pendientes.
                  </div>
                  <div v-else class="panel-scroll max-h-64 overflow-y-auto divide-y divide-border/70">
                    <Link
                      v-for="n in noLeidas"
                      :key="n.id"
                      :href="n.enlace || '/admin/notificaciones'"
                      class="block py-2.5 px-2 rounded-[7px] hover:bg-accent text-xs"
                      @click="campanaAbierta = false"
                    >
                      <p class="font-semibold text-foreground">{{ n.titulo }}</p>
                      <p class="text-muted-foreground line-clamp-2 mt-0.5">{{ n.mensaje }}</p>
                    </Link>
                  </div>
                </TabsContent>

                <TabsContent value="todas" class="mt-2">
                  <div v-if="todasNotif.length === 0" class="py-6 text-center text-xs text-muted-foreground">
                    Sin notificaciones recientes.
                  </div>
                  <div v-else class="panel-scroll max-h-64 overflow-y-auto divide-y divide-border/70">
                    <Link
                      v-for="n in todasNotif"
                      :key="n.id"
                      :href="n.enlace || '/admin/notificaciones'"
                      class="block py-2.5 px-2 rounded-[7px] hover:bg-accent text-xs"
                      @click="campanaAbierta = false"
                    >
                      <p :class="n.leida ? 'text-muted-foreground' : 'font-semibold text-foreground'">{{ n.titulo }}</p>
                      <p class="text-muted-foreground line-clamp-2 mt-0.5">{{ n.mensaje }}</p>
                    </Link>
                  </div>
                </TabsContent>
              </Tabs>

              <div class="border-t border-border bg-muted/40 px-4 py-2 text-center">
                <Link href="/admin/notificaciones" class="text-xs font-medium text-primary hover:underline" @click="campanaAbierta = false">
                  Abrir bandeja completa
                </Link>
              </div>
            </Popover>

            <!-- Menú de usuario (DropdownMenu) -->
            <DropdownMenu :items="menuUsuario" :label="sesion.user?.email || 'Cuenta'">
              <button
                type="button"
                class="flex items-center gap-2 rounded-[9px] py-1 pl-1 pr-2 hover:bg-accent transition-colors cursor-pointer"
                aria-label="Menú de usuario"
              >
                <Avatar :name="sesion.user?.name || 'U'" size="sm" />
                <span class="hidden md:inline max-w-32 truncate text-xs font-medium text-foreground">
                  {{ sesion.user?.name }}
                </span>
                <ChevronDown class="h-3.5 w-3.5 text-muted-foreground hidden sm:inline" />
              </button>
            </DropdownMenu>
          </div>
        </header>

        <main id="contenido-panel" class="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <slot />
        </main>
      </div>

      <!-- Paleta ⌘K -->
      <CommandPalette v-model:open="ui.paletaAbierta" />
    </div>
  </TooltipProvider>
</template>
