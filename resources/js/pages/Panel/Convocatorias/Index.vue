<script setup lang="ts">
import { computed, ref } from 'vue';
import { Head, Link, router, useForm } from '@inertiajs/vue3';
import type { ColumnDef } from '@tanstack/vue-table';
import { Plus, MoreHorizontal, Eye } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import DataTable from '@/components/panel/DataTable.vue';
import FilterBar from '@/components/panel/FilterBar.vue';
import RejillaCupos from '@/components/panel/RejillaCupos.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Select from '@/components/ui/Select.vue';
import Switch from '@/components/ui/Switch.vue';
import Sheet from '@/components/ui/Sheet.vue';
import FormField from '@/components/ui/FormField.vue';
import DropdownMenu from '@/components/ui/DropdownMenu.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { formatoFecha } from '@/lib/formato';
import { useSesionStore } from '@/stores/sesion';
import type { Paginacion as PagType } from '@/types';

interface ConvItem {
  id: number;
  identificador: string;
  codigo: string;
  nombre: string;
  modalidad: string;
  fecha_inicio: string;
  fecha_fin: string;
  cupos_maximos: number;
  cupos_ocupados: number;
  estado: string;
  curso: { nombre: string };
}

const props = defineProps<{
  convocatorias: PagType<ConvItem>;
  cursos: Array<{ id: number; codigo: string; nombre: string }>;
  cupos_maximos: number;
  filtros?: { estado?: string; modalidad?: string; busqueda?: string };
}>();

const sesion = useSesionStore();
const sheetAbierto = ref(false);
const busqueda = ref(props.filtros?.busqueda || '');
const estado = ref(props.filtros?.estado || '');
const modalidad = ref(props.filtros?.modalidad || '');

const hasFilters = computed(() => Boolean(busqueda.value || estado.value || modalidad.value));

const columns: ColumnDef<ConvItem, unknown>[] = [
  { id: 'codigo', accessorKey: 'codigo', header: 'Código' },
  { id: 'nombre', accessorKey: 'nombre', header: 'Edición / Curso' },
  { id: 'fechas', accessorKey: 'fecha_inicio', header: 'Fechas' },
  { id: 'cupos', accessorFn: (r) => r.cupos_ocupados, header: 'Ocupación' },
  { id: 'estado', accessorKey: 'estado', header: 'Estado' },
  { id: 'acciones', header: '', enableSorting: false, meta: { align: 'right' } },
];

const aplicarFiltros = () => {
  router.get('/admin/convocatorias', {
    busqueda: busqueda.value || undefined,
    estado: estado.value || undefined,
    modalidad: modalidad.value || undefined,
  }, { preserveState: true, replace: true });
};

const limpiarFiltros = () => {
  busqueda.value = '';
  estado.value = '';
  modalidad.value = '';
  aplicarFiltros();
};

const form = useForm({
  curso_id: String(props.cursos[0]?.id ?? ''),
  codigo: '',
  nombre: '',
  modalidad: 'virtual',
  enlace_virtual: '',
  fecha_inicio: '',
  fecha_fin: '',
  cupos_maximos: Math.min(10, props.cupos_maximos),
  abrir: true,
});

const guardar = () => {
  form.post('/admin/convocatorias', {
    onSuccess: () => {
      sheetAbierto.value = false;
      form.reset('codigo', 'nombre', 'enlace_virtual');
    },
  });
};
</script>

<template>
  <Head title="Convocatorias" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Convocatorias / Ediciones"
      descripcion="Control de fechas, modalidades, enlaces virtuales cifrados y cupos."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Convocatorias' }]"
    >
      <Button v-if="sesion.puede('convocatorias.crear')" @click="sheetAbierto = true">
        <Plus class="h-4 w-4" /> Nueva convocatoria
      </Button>
    </CabeceraPagina>

    <DataTable
      :data="convocatorias.data"
      :columns="columns"
      :paginacion="convocatorias"
      empty-title="No hay convocatorias"
      empty-description="Crea una edición para habilitar inscripciones con control de cupos."
    >
      <template #toolbar>
        <FilterBar
          v-model="busqueda"
          placeholder="Buscar por código, edición o curso..."
          :has-active-filters="hasFilters"
          @submit="aplicarFiltros"
          @clear="limpiarFiltros"
        >
          <Select
            v-model="modalidad"
            :options="[
              { value: 'virtual', label: 'Virtual' },
              { value: 'presencial', label: 'Presencial' },
            ]"
            allow-empty
            empty-label="Todas las modalidades"
            class="w-44"
            @update:model-value="aplicarFiltros"
          />
          <Select
            v-model="estado"
            :options="[
              { value: 'borrador', label: 'Borrador' },
              { value: 'abierta', label: 'Abierta' },
              { value: 'en_curso', label: 'En curso' },
              { value: 'finalizada', label: 'Finalizada' },
              { value: 'cancelada', label: 'Cancelada' },
            ]"
            allow-empty
            empty-label="Todos los estados"
            class="w-44"
            @update:model-value="aplicarFiltros"
          />
        </FilterBar>
      </template>

      <template #cell-codigo="{ row }"><span class="font-mono text-xs">{{ row.codigo }}</span></template>

      <template #cell-nombre="{ row }">
        <Link :href="`/admin/convocatorias/${row.identificador}`" class="group block">
          <p class="font-medium text-foreground group-hover:text-primary transition-colors">{{ row.nombre }}</p>
          <p class="text-xs text-muted-foreground">{{ row.curso.nombre }} · <span class="capitalize">{{ row.modalidad }}</span></p>
        </Link>
      </template>

      <template #cell-fechas="{ row }">
        <span class="text-xs tabular">{{ formatoFecha(row.fecha_inicio) }} – {{ formatoFecha(row.fecha_fin) }}</span>
      </template>

      <template #cell-cupos="{ row }">
        <RejillaCupos :ocupados="row.cupos_ocupados" :maximos="row.cupos_maximos" />
      </template>

      <template #cell-estado="{ row }">
        <EstadoBadge dominio="convocatoria" :valor="row.estado" />
      </template>

      <template #cell-acciones="{ row }">
        <DropdownMenu :items="[{ label: 'Ver detalle', icon: Eye, onSelect: () => router.visit(`/admin/convocatorias/${row.identificador}`) }]">
          <Button variant="ghost" size="icon" aria-label="Acciones"><MoreHorizontal class="h-4 w-4" /></Button>
        </DropdownMenu>
      </template>

      <template #empty-actions>
        <Button v-if="sesion.puede('convocatorias.crear')" size="sm" @click="sheetAbierto = true">
          <Plus class="h-4 w-4" /> Nueva convocatoria
        </Button>
      </template>
    </DataTable>

    <Sheet v-model:open="sheetAbierto" title="Nueva convocatoria" description="Las ediciones virtuales cifran el enlace de clase en la base de datos.">
      <form id="form-nueva-convocatoria" class="space-y-4" @submit.prevent="guardar">
        <FormField label="Curso" required :error="form.errors.curso_id">
          <Select
            v-model="form.curso_id"
            :options="cursos.map((c) => ({ value: String(c.id), label: `${c.codigo} — ${c.nombre}` }))"
          />
        </FormField>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Código" required :error="form.errors.codigo">
            <Input v-model="form.codigo" placeholder="ED-2027-01" required class="font-mono" />
          </FormField>
          <FormField label="Nombre" required :error="form.errors.nombre">
            <Input v-model="form.nombre" placeholder="Edición Enero" required />
          </FormField>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <FormField label="Modalidad" :error="form.errors.modalidad">
            <Select
              v-model="form.modalidad"
              :options="[
                { value: 'virtual', label: 'Virtual' },
                { value: 'presencial', label: 'Presencial' },
              ]"
            />
          </FormField>
          <FormField :label="`Cupos máx. (≤ ${cupos_maximos})`" required :error="form.errors.cupos_maximos">
            <Input v-model="form.cupos_maximos" type="number" min="1" :max="cupos_maximos" required />
          </FormField>
        </div>

        <FormField
          v-if="form.modalidad === 'virtual'"
          label="Enlace virtual privado (opcional)"
          hint="Se guarda cifrado y nunca aparece en la web pública ni en exportaciones."
          :error="form.errors.enlace_virtual"
        >
          <Input v-model="form.enlace_virtual" type="url" placeholder="https://meet.google.com/..." />
        </FormField>

        <div class="grid grid-cols-2 gap-3">
          <FormField label="Fecha inicio" required :error="form.errors.fecha_inicio">
            <Input v-model="form.fecha_inicio" type="date" required />
          </FormField>
          <FormField label="Fecha fin" required :error="form.errors.fecha_fin">
            <Input v-model="form.fecha_fin" type="date" required />
          </FormField>
        </div>

        <div class="flex items-center justify-between rounded-[10px] border border-border bg-muted/40 p-3">
          <div>
            <p class="text-sm font-medium">Abrir para matrículas</p>
            <p class="text-xs text-muted-foreground">Si se desactiva, queda en borrador.</p>
          </div>
          <Switch v-model="form.abrir" aria-label="Abrir para matrículas" />
        </div>
      </form>
      <template #footer>
        <Button variant="outline" @click="sheetAbierto = false">Cancelar</Button>
        <Button type="submit" form="form-nueva-convocatoria" :disabled="form.processing">Crear convocatoria</Button>
      </template>
    </Sheet>
  </PanelLayout>
</template>
