<script setup lang="ts">
import { computed, ref } from 'vue';
import { Head, Link, router } from '@inertiajs/vue3';
import type { ColumnDef } from '@tanstack/vue-table';
import { MoreHorizontal, Eye, FileText } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import DataTable from '@/components/panel/DataTable.vue';
import FilterBar from '@/components/panel/FilterBar.vue';
import Button from '@/components/ui/Button.vue';
import Select from '@/components/ui/Select.vue';
import DropdownMenu from '@/components/ui/DropdownMenu.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { formatoFecha } from '@/lib/formato';
import type { Paginacion as PagType } from '@/types';

interface RecItem {
  identificador: string;
  codigo: string;
  tipo: string;
  consumidor_nombre: string;
  consumidor_documento: string;
  estado: string;
  fecha_limite: string;
  asignado_a?: { name: string } | null;
}

const props = defineProps<{
  reclamaciones: PagType<RecItem>;
  filtros?: { estado?: string; busqueda?: string };
}>();

const busqueda = ref(props.filtros?.busqueda || '');
const estado = ref(props.filtros?.estado || '');
const hasFilters = computed(() => Boolean(busqueda.value || estado.value));

const columns: ColumnDef<RecItem, unknown>[] = [
  { id: 'codigo', accessorKey: 'codigo', header: 'Código' },
  { id: 'consumidor', accessorKey: 'consumidor_nombre', header: 'Consumidor' },
  { id: 'tipo', accessorKey: 'tipo', header: 'Tipo' },
  { id: 'fecha_limite', accessorKey: 'fecha_limite', header: 'Plazo límite' },
  { id: 'estado', accessorKey: 'estado', header: 'Estado' },
  { id: 'acciones', header: '', enableSorting: false, meta: { align: 'right' } },
];

const aplicarFiltros = () => {
  router.get('/admin/reclamaciones', {
    busqueda: busqueda.value || undefined,
    estado: estado.value || undefined,
  }, { preserveState: true, replace: true });
};

const limpiarFiltros = () => {
  busqueda.value = '';
  estado.value = '';
  aplicarFiltros();
};
</script>

<template>
  <Head title="Libro de Reclamaciones" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Libro de Reclamaciones"
      descripcion="Seguimiento de hojas virtuales con plazo legal de 15 días hábiles."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Reclamaciones' }]"
    />

    <DataTable
      :data="reclamaciones.data"
      :columns="columns"
      :paginacion="reclamaciones"
      empty-title="Sin hojas registradas"
      empty-description="No hay reclamos ni quejas pendientes en este filtro."
    >
      <template #toolbar>
        <FilterBar
          v-model="busqueda"
          placeholder="Buscar por código, consumidor o documento..."
          :has-active-filters="hasFilters"
          @submit="aplicarFiltros"
          @clear="limpiarFiltros"
        >
          <Select
            v-model="estado"
            :options="[
              { value: 'recibida', label: 'Recibida' },
              { value: 'en_revision', label: 'En revisión' },
              { value: 'respondida', label: 'Respondida' },
              { value: 'cerrada', label: 'Cerrada' },
            ]"
            allow-empty
            empty-label="Todos los estados"
            class="w-44"
            @update:model-value="aplicarFiltros"
          />
        </FilterBar>
      </template>

      <template #cell-codigo="{ row }"><span class="font-mono text-xs">{{ row.codigo }}</span></template>
      <template #cell-consumidor="{ row }">
        <Link :href="`/admin/reclamaciones/${row.identificador}`" class="group block">
          <p class="font-medium text-foreground group-hover:text-primary">{{ row.consumidor_nombre }}</p>
          <p class="text-[11px] font-mono text-muted-foreground">{{ row.consumidor_documento }}</p>
        </Link>
      </template>
      <template #cell-tipo="{ row }"><span class="capitalize text-xs">{{ row.tipo }}</span></template>
      <template #cell-fecha_limite="{ row }"><span class="text-xs tabular">{{ formatoFecha(row.fecha_limite) }}</span></template>
      <template #cell-estado="{ row }"><EstadoBadge dominio="reclamacion" :valor="row.estado" /></template>
      <template #cell-acciones="{ row }">
        <DropdownMenu
          :items="[
            { label: 'Atender hoja', icon: Eye, onSelect: () => router.visit(`/admin/reclamaciones/${row.identificador}`) },
            { label: 'Descargar PDF', icon: FileText, href: `/admin/reclamaciones/${row.identificador}/pdf` },
          ]"
        >
          <Button variant="ghost" size="icon" aria-label="Acciones"><MoreHorizontal class="h-4 w-4" /></Button>
        </DropdownMenu>
      </template>
    </DataTable>
  </PanelLayout>
</template>
