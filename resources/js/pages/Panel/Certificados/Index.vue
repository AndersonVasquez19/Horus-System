<script setup lang="ts">
import { computed, ref } from 'vue';
import { Head, router } from '@inertiajs/vue3';
import type { ColumnDef } from '@tanstack/vue-table';
import { MoreHorizontal, FileText, ExternalLink, Ban } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import DataTable from '@/components/panel/DataTable.vue';
import FilterBar from '@/components/panel/FilterBar.vue';
import Button from '@/components/ui/Button.vue';
import Select from '@/components/ui/Select.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DropdownMenu from '@/components/ui/DropdownMenu.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { formatoFecha } from '@/lib/formato';
import { useSesionStore } from '@/stores/sesion';
import type { Paginacion as PagType } from '@/types';

interface CertItem {
  id: string;
  codigo: string;
  estudiante_nombre: string;
  estudiante_dni: string;
  curso_nombre: string;
  fecha_emision: string;
  estado: string;
}

const props = defineProps<{
  certificados: PagType<CertItem>;
  filtros?: { busqueda?: string; estado?: string };
}>();

const sesion = useSesionStore();
const busqueda = ref(props.filtros?.busqueda || '');
const estado = ref(props.filtros?.estado || '');
const anularId = ref<string | null>(null);

const hasFilters = computed(() => Boolean(busqueda.value || estado.value));

const columns: ColumnDef<CertItem, unknown>[] = [
  { id: 'codigo', accessorKey: 'codigo', header: 'Código' },
  { id: 'estudiante', accessorKey: 'estudiante_nombre', header: 'Estudiante' },
  { id: 'curso_nombre', accessorKey: 'curso_nombre', header: 'Curso' },
  { id: 'fecha_emision', accessorKey: 'fecha_emision', header: 'Emisión' },
  { id: 'estado', accessorKey: 'estado', header: 'Estado' },
  { id: 'acciones', header: '', enableSorting: false, meta: { align: 'right' } },
];

const aplicarFiltros = () => {
  router.get('/admin/certificados', {
    busqueda: busqueda.value || undefined,
    estado: estado.value || undefined,
  }, { preserveState: true, replace: true });
};

const limpiarFiltros = () => {
  busqueda.value = '';
  estado.value = '';
  aplicarFiltros();
};

const confirmarAnulacion = (motivo: string) => {
  if (!anularId.value) return;
  router.post(`/admin/certificados/${anularId.value}/anular`, { motivo }, {
    onFinish: () => { anularId.value = null; },
  });
};
</script>

<template>
  <Head title="Certificados" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Certificados"
      descripcion="Emisión vinculada a matrículas sin deuda y verificación pública por código QR."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Certificados' }]"
    />

    <DataTable
      :data="certificados.data"
      :columns="columns"
      :paginacion="certificados"
      empty-title="Sin certificados emitidos"
      empty-description="Emite certificados desde la ficha de una matrícula sin saldo pendiente."
    >
      <template #toolbar>
        <FilterBar
          v-model="busqueda"
          placeholder="Buscar por código, DNI, estudiante o curso..."
          :has-active-filters="hasFilters"
          @submit="aplicarFiltros"
          @clear="limpiarFiltros"
        >
          <Select
            v-model="estado"
            :options="[
              { value: 'emitido', label: 'Emitidos' },
              { value: 'anulado', label: 'Anulados' },
            ]"
            allow-empty
            empty-label="Todos los estados"
            class="w-40"
            @update:model-value="aplicarFiltros"
          />
        </FilterBar>
      </template>

      <template #cell-codigo="{ row }"><span class="font-mono text-xs">{{ row.codigo }}</span></template>
      <template #cell-estudiante="{ row }">
        <p class="font-medium text-foreground">{{ row.estudiante_nombre }}</p>
        <p class="text-[11px] font-mono text-muted-foreground">DNI {{ row.estudiante_dni }}</p>
      </template>
      <template #cell-fecha_emision="{ row }"><span class="text-xs tabular">{{ formatoFecha(row.fecha_emision) }}</span></template>
      <template #cell-estado="{ row }"><EstadoBadge dominio="certificado" :valor="row.estado" /></template>
      <template #cell-acciones="{ row }">
        <DropdownMenu
          :items="[
            { label: 'Descargar PDF', icon: FileText, href: `/admin/certificados/${row.id}/pdf` },
            { label: 'Verificar QR', icon: ExternalLink, href: `/verificar/${row.codigo}` },
            ...(row.estado === 'emitido' && sesion.puede('certificados.anular')
              ? [{ label: 'Anular certificado', icon: Ban, destructive: true, separatorBefore: true, onSelect: () => { anularId = row.id; } }]
              : []),
          ]"
        >
          <Button variant="ghost" size="icon" aria-label="Acciones"><MoreHorizontal class="h-4 w-4" /></Button>
        </DropdownMenu>
      </template>
    </DataTable>

    <ConfirmDialog
      :open="anularId !== null"
      title="Anular certificado"
      description="El código QR seguirá respondiendo públicamente indicando que el certificado fue anulado."
      confirm-label="Anular certificado"
      destructive
      require-reason
      @update:open="(v) => { if (!v) anularId = null; }"
      @confirm="confirmarAnulacion"
    />
  </PanelLayout>
</template>
