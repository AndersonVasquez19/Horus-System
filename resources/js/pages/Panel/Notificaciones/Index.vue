<script setup lang="ts">
import { Head, Link, router } from '@inertiajs/vue3';
import { CheckCheck, Check } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import SectionCard from '@/components/panel/SectionCard.vue';
import EmptyState from '@/components/panel/EmptyState.vue';
import Paginacion from '@/components/panel/Paginacion.vue';
import Button from '@/components/ui/Button.vue';
import { formatoFecha } from '@/lib/formato';
import type { Paginacion as PagType } from '@/types';

defineProps<{
  notificaciones: PagType<{
    id: number;
    tipo: string;
    titulo: string;
    mensaje: string;
    enlace: string | null;
    leida: boolean;
    created_at: string;
  }>;
}>();

const marcarLeida = (id: number) => router.post(`/admin/notificaciones/${id}/leida`, {}, { preserveScroll: true });
const marcarTodas = () => router.post('/admin/notificaciones/leer-todas', {}, { preserveScroll: true });
</script>

<template>
  <Head title="Notificaciones" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Notificaciones"
      descripcion="Avisos operativos internos del equipo."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Notificaciones' }]"
    >
      <Button variant="outline" @click="marcarTodas">
        <CheckCheck class="h-4 w-4" /> Marcar todas leídas
      </Button>
    </CabeceraPagina>

    <SectionCard body-class="p-0">
      <div v-if="notificaciones.data.length > 0" class="divide-y divide-border/80">
        <div
          v-for="n in notificaciones.data"
          :key="n.id"
          :class="['px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3', n.leida ? 'opacity-70' : 'bg-primary-soft/25']"
        >
          <div class="min-w-0 space-y-1">
            <div class="flex items-center gap-2">
              <span v-if="!n.leida" class="h-2 w-2 rounded-full bg-primary shrink-0" />
              <Link :href="n.enlace || '#'" class="text-sm font-semibold text-foreground hover:text-primary">{{ n.titulo }}</Link>
            </div>
            <p class="text-xs text-muted-foreground">{{ n.mensaje }}</p>
            <p class="text-[11px] text-subtle-foreground tabular">{{ formatoFecha(n.created_at) }}</p>
          </div>
          <Button v-if="!n.leida" size="sm" variant="ghost" @click="marcarLeida(n.id)">
            <Check class="h-3.5 w-3.5" /> Leída
          </Button>
        </div>
      </div>
      <EmptyState v-else title="Sin notificaciones" description="Cuando haya nuevos mensajes, reclamaciones o alertas aparecerán aquí." />
      <div v-if="notificaciones.last_page > 1" class="border-t border-border px-5 py-3">
        <Paginacion :paginacion="notificaciones" />
      </div>
    </SectionCard>
  </PanelLayout>
</template>
