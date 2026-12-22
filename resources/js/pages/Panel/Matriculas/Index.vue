<script setup lang="ts">
import { computed, ref } from 'vue';
import { Head, Link, router, useForm } from '@inertiajs/vue3';
import type { ColumnDef } from '@tanstack/vue-table';
import { Plus, Download, MoreHorizontal, Eye } from 'lucide-vue-next';
import { useQuery } from '@tanstack/vue-query';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import DataTable from '@/components/panel/DataTable.vue';
import FilterBar from '@/components/panel/FilterBar.vue';
import Progress from '@/components/ui/Progress.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Select from '@/components/ui/Select.vue';
import Sheet from '@/components/ui/Sheet.vue';
import FormField from '@/components/ui/FormField.vue';
import DropdownMenu from '@/components/ui/DropdownMenu.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { apiJson } from '@/lib/api';
import { formatoFecha, formatoMoneda } from '@/lib/formato';
import { useSesionStore } from '@/stores/sesion';
import type { Paginacion as PagType } from '@/types';

interface MatItem {
  id: number;
  codigo: string;
  fecha_matricula: string;
  monto_total: string;
  monto_pagado: string;
  estado: string;
  estudiante: { dni: string; nombres: string; apellidos: string };
  curso: { nombre: string };
  convocatoria: { codigo: string };
}

const props = defineProps<{
  matriculas: PagType<MatItem>;
  filtros?: { estado?: string; busqueda?: string };
}>();

const sesion = useSesionStore();
const sheetAbierto = ref(false);
const busqueda = ref(props.filtros?.busqueda || '');
const estado = ref(props.filtros?.estado || '');

const hasFilters = computed(() => Boolean(busqueda.value || estado.value));

const columns: ColumnDef<MatItem, unknown>[] = [
  { id: 'codigo', accessorKey: 'codigo', header: 'Código' },
  { id: 'estudiante', accessorFn: (r) => `${r.estudiante.apellidos}, ${r.estudiante.nombres}`, header: 'Estudiante' },
  { id: 'curso', accessorFn: (r) => r.curso.nombre, header: 'Curso / Edición' },
  { id: 'fecha_matricula', accessorKey: 'fecha_matricula', header: 'Fecha' },
  { id: 'pago', accessorFn: (r) => Number(r.monto_pagado), header: 'Pago' },
  { id: 'estado', accessorKey: 'estado', header: 'Estado' },
  { id: 'acciones', header: '', enableSorting: false, meta: { align: 'right' } },
];

const aplicarFiltros = () => {
  router.get('/admin/matriculas', {
    busqueda: busqueda.value || undefined,
    estado: estado.value || undefined,
  }, { preserveState: true, replace: true });
};

const limpiarFiltros = () => {
  busqueda.value = '';
  estado.value = '';
  aplicarFiltros();
};

const { data: estOpciones } = useQuery({
  queryKey: ['opciones-estudiantes'],
  queryFn: () => apiJson<{ items: Array<{ id: number; label: string }> }>('/api/v1/opciones/estudiantes'),
  enabled: sheetAbierto,
});

const { data: curOpciones } = useQuery({
  queryKey: ['opciones-cursos'],
  queryFn: () =>
    apiJson<{
      items: Array<{
        id: number;
        nombre: string;
        precio: string;
        convocatorias: Array<{ id: number; codigo: string; nombre: string; cupos_disponibles: number }>;
      }>;
    }>('/api/v1/opciones/cursos'),
  enabled: sheetAbierto,
});

const form = useForm({
  estudiante_id: '',
  curso_id: '',
  convocatoria_id: '',
  fecha_matricula: new Date().toISOString().slice(0, 10),
  monto_total: '',
});

const convocatoriasDelCurso = computed(() =>
  (curOpciones.value?.items.find((c) => String(c.id) === String(form.curso_id))?.convocatorias ?? [])
    .map((v) => ({
      value: String(v.id),
      label: `${v.codigo} — ${v.nombre}`,
      description: `${v.cupos_disponibles} cupo(s) disponible(s)`,
      disabled: v.cupos_disponibles <= 0,
    }))
);

const guardar = () => {
  form.post('/admin/matriculas', {
    onSuccess: () => {
      sheetAbierto.value = false;
      form.reset();
    },
  });
};
</script>

<template>
  <Head title="Matrículas" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Matrículas"
      descripcion="Control de cupos, pagos parciales libres y constancias PDF."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Matrículas' }]"
    >
      <a
        v-if="sesion.puede('matriculas.exportar')"
        href="/admin/matriculas/exportar"
        class="inline-flex h-9 items-center gap-2 rounded-[8px] border border-border-strong bg-card px-3.5 text-sm font-medium shadow-card hover:bg-accent"
      >
        <Download class="h-4 w-4 text-muted-foreground" /> Excel
      </a>
      <Button v-if="sesion.puede('matriculas.crear')" @click="sheetAbierto = true">
        <Plus class="h-4 w-4" /> Nueva matrícula
      </Button>
    </CabeceraPagina>

    <DataTable
      :data="matriculas.data"
      :columns="columns"
      :paginacion="matriculas"
      empty-title="No hay matrículas"
      empty-description="Registra una matrícula seleccionando estudiante, curso y convocatoria abierta."
    >
      <template #toolbar>
        <FilterBar
          v-model="busqueda"
          placeholder="Buscar por código, DNI o apellido..."
          :has-active-filters="hasFilters"
          @submit="aplicarFiltros"
          @clear="limpiarFiltros"
        >
          <Select
            v-model="estado"
            :options="[
              { value: 'pendiente', label: 'Pendiente' },
              { value: 'pagada', label: 'Pagada' },
              { value: 'anulada', label: 'Anulada' },
            ]"
            allow-empty
            empty-label="Todos los estados"
            class="w-44"
            @update:model-value="aplicarFiltros"
          />
        </FilterBar>
      </template>

      <template #cell-codigo="{ row }"><span class="font-mono text-xs">{{ row.codigo }}</span></template>

      <template #cell-estudiante="{ row }">
        <Link :href="`/admin/matriculas/${row.id}`" class="group block">
          <p class="font-medium text-foreground group-hover:text-primary transition-colors">{{ row.estudiante.apellidos }}, {{ row.estudiante.nombres }}</p>
          <p class="text-[11px] text-muted-foreground font-mono">DNI {{ row.estudiante.dni }}</p>
        </Link>
      </template>

      <template #cell-curso="{ row }">
        <p class="text-sm">{{ row.curso.nombre }}</p>
        <p class="text-[11px] text-muted-foreground font-mono">{{ row.convocatoria.codigo }}</p>
      </template>

      <template #cell-fecha_matricula="{ row }">
        <span class="text-xs tabular">{{ formatoFecha(row.fecha_matricula) }}</span>
      </template>

      <template #cell-pago="{ row }">
        <div class="w-32 space-y-1">
          <div class="text-[11px] tabular">
            <span class="font-semibold">{{ formatoMoneda(row.monto_pagado) }}</span>
            <span class="text-muted-foreground"> / {{ formatoMoneda(row.monto_total) }}</span>
          </div>
          <Progress
            :value="Number(row.monto_pagado)"
            :max="Math.max(1, Number(row.monto_total))"
            :tone="Number(row.monto_pagado) >= Number(row.monto_total) ? 'success' : 'primary'"
            class="h-1.5"
          />
        </div>
      </template>

      <template #cell-estado="{ row }"><EstadoBadge dominio="matricula" :valor="row.estado" /></template>

      <template #cell-acciones="{ row }">
        <DropdownMenu :items="[{ label: 'Ver detalle', icon: Eye, onSelect: () => router.visit(`/admin/matriculas/${row.id}`) }]">
          <Button variant="ghost" size="icon" aria-label="Acciones"><MoreHorizontal class="h-4 w-4" /></Button>
        </DropdownMenu>
      </template>

      <template #empty-actions>
        <Button v-if="sesion.puede('matriculas.crear')" size="sm" @click="sheetAbierto = true">
          <Plus class="h-4 w-4" /> Nueva matrícula
        </Button>
      </template>
    </DataTable>

    <Sheet v-model:open="sheetAbierto" title="Nueva matrícula" description="El cupo se reserva de inmediato y se genera la obligación de pago.">
      <form id="form-nueva-matricula" class="space-y-4" @submit.prevent="guardar">
        <FormField label="Estudiante" required :error="form.errors.estudiante_id">
          <Select
            v-model="form.estudiante_id"
            placeholder="Selecciona un estudiante"
            :options="(estOpciones?.items ?? []).map((e) => ({ value: String(e.id), label: e.label }))"
          />
        </FormField>

        <FormField label="Curso" required :error="form.errors.curso_id">
          <Select
            v-model="form.curso_id"
            placeholder="Selecciona un curso"
            :options="(curOpciones?.items ?? []).map((c) => ({ value: String(c.id), label: c.nombre, description: `S/ ${c.precio}` }))"
            @update:model-value="form.convocatoria_id = ''"
          />
        </FormField>

        <FormField label="Convocatoria abierta" required :error="form.errors.convocatoria_id">
          <Select
            v-model="form.convocatoria_id"
            placeholder="Selecciona una convocatoria"
            :options="convocatoriasDelCurso"
            :disabled="!form.curso_id"
          />
        </FormField>

        <div class="grid grid-cols-2 gap-3">
          <FormField label="Fecha" required :error="form.errors.fecha_matricula">
            <Input v-model="form.fecha_matricula" type="date" required />
          </FormField>
          <FormField label="Monto (opcional)" hint="Por defecto, precio del curso." :error="form.errors.monto_total">
            <Input v-model="form.monto_total" type="number" step="0.01" placeholder="Precio del curso" />
          </FormField>
        </div>
      </form>
      <template #footer>
        <Button variant="outline" @click="sheetAbierto = false">Cancelar</Button>
        <Button type="submit" form="form-nueva-matricula" :disabled="form.processing">Matricular</Button>
      </template>
    </Sheet>
  </PanelLayout>
</template>
