<script setup lang="ts">
import { computed, ref } from 'vue';
import { Head, Link, router, useForm } from '@inertiajs/vue3';
import type { ColumnDef } from '@tanstack/vue-table';
import { Plus, MoreHorizontal, Eye, Globe, FileText } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import DataTable from '@/components/panel/DataTable.vue';
import FilterBar from '@/components/panel/FilterBar.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Textarea from '@/components/ui/Textarea.vue';
import Select from '@/components/ui/Select.vue';
import Sheet from '@/components/ui/Sheet.vue';
import FormField from '@/components/ui/FormField.vue';
import DropdownMenu from '@/components/ui/DropdownMenu.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { formatoMoneda } from '@/lib/formato';
import { useSesionStore } from '@/stores/sesion';
import type { Paginacion as PagType } from '@/types';

interface CursoItem {
  id: number;
  codigo: string;
  nombre: string;
  modalidad: string;
  duracion_horas: number;
  precio: string;
  estado: string;
  convocatorias_count: number;
  matriculas_count: number;
  publicacion: { publicado: boolean } | null;
}

const props = defineProps<{
  cursos: PagType<CursoItem>;
  filtros: { busqueda: string; estado?: string; modalidad?: string };
}>();

const sesion = useSesionStore();
const sheetAbierto = ref(false);
const busqueda = ref(props.filtros.busqueda || '');
const estado = ref(props.filtros.estado || '');
const modalidad = ref(props.filtros.modalidad || '');

const hasFilters = computed(() => Boolean(busqueda.value || estado.value || modalidad.value));

const columns: ColumnDef<CursoItem, unknown>[] = [
  { id: 'codigo', accessorKey: 'codigo', header: 'Código' },
  { id: 'nombre', accessorKey: 'nombre', header: 'Curso' },
  { id: 'modalidad', accessorKey: 'modalidad', header: 'Modalidad' },
  { id: 'duracion_horas', accessorKey: 'duracion_horas', header: 'Horas' },
  { id: 'precio', accessorKey: 'precio', header: 'Precio' },
  { id: 'web', accessorFn: (r) => (r.publicacion?.publicado ? 1 : 0), header: 'Web' },
  { id: 'estado', accessorKey: 'estado', header: 'Estado' },
  { id: 'acciones', header: '', enableSorting: false, meta: { align: 'right' } },
];

const aplicarFiltros = () => {
  router.get('/admin/cursos', {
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
  codigo: '',
  nombre: '',
  descripcion: '',
  modalidad: 'virtual',
  duracion_horas: 24,
  precio: '150.00',
  grupo_whatsapp_url: '',
});

const guardar = () => {
  form.post('/admin/cursos', {
    onSuccess: () => {
      sheetAbierto.value = false;
      form.reset();
    },
  });
};
</script>

<template>
  <Head title="Cursos" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Cursos"
      descripcion="Catálogo académico independiente y publicación editorial controlada."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Cursos' }]"
    >
      <Button v-if="sesion.puede('cursos.crear')" @click="sheetAbierto = true">
        <Plus class="h-4 w-4" /> Nuevo curso
      </Button>
    </CabeceraPagina>

    <DataTable
      :data="cursos.data"
      :columns="columns"
      :paginacion="cursos"
      empty-title="Aún no hay cursos"
      empty-description="Crea tu primer curso para habilitar convocatorias, matrículas y publicación web."
    >
      <template #toolbar>
        <FilterBar
          v-model="busqueda"
          placeholder="Buscar por código o nombre..."
          :has-active-filters="hasFilters"
          @submit="aplicarFiltros"
          @clear="limpiarFiltros"
        >
          <Select
            v-model="modalidad"
            :options="[
              { value: 'virtual', label: 'Virtual' },
              { value: 'presencial', label: 'Presencial' },
              { value: 'semipresencial', label: 'Semipresencial' },
            ]"
            allow-empty
            empty-label="Todas las modalidades"
            class="w-48"
            @update:model-value="aplicarFiltros"
          />
          <Select
            v-model="estado"
            :options="[
              { value: 'activo', label: 'Activos' },
              { value: 'inactivo', label: 'Inactivos' },
            ]"
            allow-empty
            empty-label="Todos los estados"
            class="w-40"
            @update:model-value="aplicarFiltros"
          />
        </FilterBar>
      </template>

      <template #cell-codigo="{ row }">
        <span class="font-mono text-xs">{{ row.codigo }}</span>
      </template>

      <template #cell-nombre="{ row }">
        <Link :href="`/admin/cursos/${row.id}`" class="group block">
          <p class="font-medium text-foreground group-hover:text-primary transition-colors">{{ row.nombre }}</p>
          <p class="text-[11px] text-muted-foreground tabular">{{ row.convocatorias_count }} edición(es) · {{ row.matriculas_count }} matrícula(s)</p>
        </Link>
      </template>

      <template #cell-modalidad="{ row }">
        <span class="capitalize text-xs">{{ row.modalidad }}</span>
      </template>

      <template #cell-duracion_horas="{ row }">
        <span class="text-xs tabular">{{ row.duracion_horas }} h</span>
      </template>

      <template #cell-precio="{ row }">
        <span class="text-xs font-medium tabular">{{ formatoMoneda(row.precio) }}</span>
      </template>

      <template #cell-web="{ row }">
        <span
          v-if="row.publicacion?.publicado"
          class="inline-flex items-center gap-1 rounded-full bg-success-bg px-2 py-0.5 text-[11px] font-medium text-success-fg"
        >
          <Globe class="h-3 w-3" /> Publicado
        </span>
        <span v-else class="inline-flex items-center gap-1 rounded-full bg-neutral-bg px-2 py-0.5 text-[11px] font-medium text-neutral-fg">
          <FileText class="h-3 w-3" /> Borrador
        </span>
      </template>

      <template #cell-estado="{ row }">
        <EstadoBadge dominio="general" :valor="row.estado" />
      </template>

      <template #cell-acciones="{ row }">
        <DropdownMenu :items="[{ label: 'Gestionar curso', icon: Eye, onSelect: () => router.visit(`/admin/cursos/${row.id}`) }]">
          <Button variant="ghost" size="icon" aria-label="Acciones"><MoreHorizontal class="h-4 w-4" /></Button>
        </DropdownMenu>
      </template>

      <template #empty-actions>
        <Button v-if="sesion.puede('cursos.crear')" size="sm" @click="sheetAbierto = true">
          <Plus class="h-4 w-4" /> Nuevo curso
        </Button>
      </template>
    </DataTable>

    <Sheet v-model:open="sheetAbierto" title="Nuevo curso" description="Los cursos no se publican en la web automáticamente.">
      <form id="form-nuevo-curso" class="space-y-4" @submit.prevent="guardar">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FormField label="Código" required :error="form.errors.codigo">
            <Input v-model="form.codigo" placeholder="CUR-001" required class="font-mono" />
          </FormField>
          <div class="sm:col-span-2">
            <FormField label="Nombre del curso" required :error="form.errors.nombre">
              <Input v-model="form.nombre" required />
            </FormField>
          </div>
        </div>
        <FormField label="Descripción académica" required :error="form.errors.descripcion">
          <Textarea v-model="form.descripcion" :rows="3" required />
        </FormField>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FormField label="Modalidad" required :error="form.errors.modalidad">
            <Select
              v-model="form.modalidad"
              :options="[
                { value: 'virtual', label: 'Virtual' },
                { value: 'presencial', label: 'Presencial' },
                { value: 'semipresencial', label: 'Semipresencial' },
              ]"
            />
          </FormField>
          <FormField label="Duración (horas)" required :error="form.errors.duracion_horas">
            <Input v-model="form.duracion_horas" type="number" min="1" max="2000" required />
          </FormField>
          <FormField label="Precio (S/)" required :error="form.errors.precio">
            <Input v-model="form.precio" type="number" step="0.01" min="0" required />
          </FormField>
        </div>
        <FormField label="Enlace del grupo de WhatsApp (opcional)" :error="form.errors.grupo_whatsapp_url">
          <Input v-model="form.grupo_whatsapp_url" type="url" placeholder="https://chat.whatsapp.com/..." />
        </FormField>
      </form>
      <template #footer>
        <Button variant="outline" @click="sheetAbierto = false">Cancelar</Button>
        <Button type="submit" form="form-nuevo-curso" :disabled="form.processing">Crear curso</Button>
      </template>
    </Sheet>
  </PanelLayout>
</template>
