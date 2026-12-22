<script setup lang="ts">
import { ref } from 'vue';
import { Head, router } from '@inertiajs/vue3';
import type { ColumnDef } from '@tanstack/vue-table';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import DataTable from '@/components/panel/DataTable.vue';
import FilterBar from '@/components/panel/FilterBar.vue';
import { formatoFecha } from '@/lib/formato';
import type { Paginacion as PagType } from '@/types';

interface LogItem {
  id: number;
  accion: string;
  entidad: string | null;
  entidad_id: string | null;
  descripcion: string | null;
  ip: string | null;
  created_at: string;
  user: { name: string; email: string } | null;
}

const props = defineProps<{
  logs: PagType<LogItem>;
  filtros: { accion: string };
}>();

const accion = ref(props.filtros.accion || '');

const columns: ColumnDef<LogItem, unknown>[] = [
  { id: 'created_at', accessorKey: 'created_at', header: 'Fecha' },
  { id: 'accion', accessorKey: 'accion', header: 'Acción' },
  { id: 'user', accessorFn: (r) => r.user?.name || 'Sistema', header: 'Usuario' },
  { id: 'descripcion', accessorKey: 'descripcion', header: 'Detalle', enableSorting: false },
  { id: 'ip', accessorKey: 'ip', header: 'IP' },
];

const aplicar = () => router.get('/admin/auditoria', { accion: accion.value || undefined }, { preserveState: true, replace: true });
const limpiar = () => { accion.value = ''; aplicar(); };
</script>

<template>
  <Head title="Auditoría" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Auditoría"
      descripcion="Registro inmutable de acciones relevantes del sistema."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Auditoría' }]"
    />

    <DataTable :data="logs.data" :columns="columns" :paginacion="logs" empty-title="Sin eventos registrados">
      <template #toolbar>
        <FilterBar
          v-model="accion"
          placeholder="Filtrar por acción (ej. pago_, matricula_, login)..."
          :has-active-filters="Boolean(accion)"
          @submit="aplicar"
          @clear="limpiar"
        />
      </template>
      <template #cell-created_at="{ row }"><span class="text-xs tabular">{{ formatoFecha(row.created_at) }}</span></template>
      <template #cell-accion="{ row }">
        <span class="rounded bg-muted px-2 py-0.5 font-mono text-[11px] font-medium text-foreground">{{ row.accion }}</span>
      </template>
      <template #cell-user="{ row }">
        <p class="text-xs font-medium text-foreground">{{ row.user?.name || 'Sistema' }}</p>
        <p v-if="row.user?.email" class="text-[11px] text-muted-foreground">{{ row.user.email }}</p>
      </template>
      <template #cell-descripcion="{ row }"><span class="text-xs text-muted-foreground">{{ row.descripcion || '—' }}</span></template>
      <template #cell-ip="{ row }"><span class="font-mono text-[11px] text-subtle-foreground">{{ row.ip || '—' }}</span></template>
    </DataTable>
  </PanelLayout>
</template>
