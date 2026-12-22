<script setup lang="ts">
import { ref } from 'vue';
import { Head, router } from '@inertiajs/vue3';
import type { ColumnDef } from '@tanstack/vue-table';
import { Check, Mail } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import DataTable from '@/components/panel/DataTable.vue';
import FilterBar from '@/components/panel/FilterBar.vue';
import Button from '@/components/ui/Button.vue';
import Select from '@/components/ui/Select.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { formatoFecha } from '@/lib/formato';
import { useSesionStore } from '@/stores/sesion';
import type { Paginacion as PagType } from '@/types';

interface MsgItem {
  identificador: string;
  nombre: string;
  email: string;
  telefono: string | null;
  asunto: string;
  mensaje: string;
  estado: string;
  created_at: string;
  nota_atencion: string | null;
}

const props = defineProps<{
  mensajes: PagType<MsgItem>;
  filtros?: { estado?: string };
}>();

const sesion = useSesionStore();
const estado = ref(props.filtros?.estado || '');
const atenderId = ref<string | null>(null);

const columns: ColumnDef<MsgItem, unknown>[] = [
  { id: 'remitente', accessorKey: 'nombre', header: 'Remitente' },
  { id: 'asunto', accessorKey: 'asunto', header: 'Asunto y mensaje' },
  { id: 'created_at', accessorKey: 'created_at', header: 'Fecha' },
  { id: 'estado', accessorKey: 'estado', header: 'Estado' },
  { id: 'acciones', header: '', enableSorting: false, meta: { align: 'right' } },
];

const aplicarFiltros = () => {
  router.get('/admin/mensajes', { estado: estado.value || undefined }, { preserveState: true, replace: true });
};

const marcarAtendido = (nota: string) => {
  if (!atenderId.value) return;
  router.post(`/admin/mensajes/${atenderId.value}/atender`, { nota_atencion: nota || null }, {
    onFinish: () => { atenderId.value = null; },
  });
};
</script>

<template>
  <Head title="Mensajes de contacto" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Mensajes de contacto"
      descripcion="Consultas recibidas desde el formulario público."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Mensajes' }]"
    />

    <DataTable
      :data="mensajes.data"
      :columns="columns"
      :paginacion="mensajes"
      empty-title="Sin mensajes"
      empty-description="Las consultas del formulario /contactos aparecerán aquí."
    >
      <template #toolbar>
        <FilterBar :has-active-filters="Boolean(estado)" @clear="estado = ''; aplicarFiltros()">
          <Select
            v-model="estado"
            :options="[
              { value: 'nuevo', label: 'Nuevos' },
              { value: 'atendido', label: 'Atendidos' },
            ]"
            allow-empty
            empty-label="Todos"
            class="w-40"
            @update:model-value="aplicarFiltros"
          />
        </FilterBar>
      </template>

      <template #cell-remitente="{ row }">
        <p class="font-medium text-foreground">{{ row.nombre }}</p>
        <a :href="`mailto:${row.email}`" class="inline-flex items-center gap-1 text-[11px] text-primary hover:underline">
          <Mail class="h-3 w-3" /> {{ row.email }}
        </a>
      </template>

      <template #cell-asunto="{ row }">
        <p class="font-medium text-foreground">{{ row.asunto }}</p>
        <p class="text-xs text-muted-foreground line-clamp-2 max-w-md">{{ row.mensaje }}</p>
      </template>

      <template #cell-created_at="{ row }"><span class="text-xs tabular">{{ formatoFecha(row.created_at) }}</span></template>
      <template #cell-estado="{ row }"><EstadoBadge dominio="general" :valor="row.estado" /></template>

      <template #cell-acciones="{ row }">
        <Button
          v-if="row.estado === 'nuevo' && sesion.puede('reclamaciones.gestionar')"
          size="sm"
          variant="outline"
          @click="atenderId = row.identificador"
        >
          <Check class="h-3.5 w-3.5 text-success-fg" /> Atender
        </Button>
      </template>
    </DataTable>

    <ConfirmDialog
      :open="atenderId !== null"
      title="Marcar mensaje como atendido"
      description="Puedes agregar una nota breve de seguimiento."
      confirm-label="Marcar atendido"
      require-reason
      :reason-min-length="1"
      reason-label="Nota de atención"
      reason-placeholder="Ej. Respondido por WhatsApp"
      @update:open="(v) => { if (!v) atenderId = null; }"
      @confirm="marcarAtendido"
    />
  </PanelLayout>
</template>
