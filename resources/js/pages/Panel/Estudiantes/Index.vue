<script setup lang="ts">
import { computed, ref } from 'vue';
import { Head, Link, router, useForm } from '@inertiajs/vue3';
import type { ColumnDef } from '@tanstack/vue-table';
import { Plus, Download, Search, Loader2, MoreHorizontal, Eye, CheckCircle2 } from 'lucide-vue-next';
import { toast } from 'vue-sonner';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import DataTable from '@/components/panel/DataTable.vue';
import FilterBar from '@/components/panel/FilterBar.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Select from '@/components/ui/Select.vue';
import Sheet from '@/components/ui/Sheet.vue';
import FormField from '@/components/ui/FormField.vue';
import DropdownMenu from '@/components/ui/DropdownMenu.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import Avatar from '@/components/ui/Avatar.vue';
import { apiJson } from '@/lib/api';
import { useSesionStore } from '@/stores/sesion';
import type { Paginacion as PagType } from '@/types';

interface EstudianteItem {
  id: number;
  dni: string;
  nombres: string;
  apellidos: string;
  email: string | null;
  telefono: string | null;
  estado: string;
  reniec_estado: string | null;
  matriculas_count: number;
}

const props = defineProps<{
  estudiantes: PagType<EstudianteItem>;
  filtros: { busqueda: string; estado: string };
}>();

const sesion = useSesionStore();
const busqueda = ref(props.filtros.busqueda);
const estado = ref(props.filtros.estado);
const sheetAbierto = ref(false);
const consultandoDni = ref(false);

const hasFilters = computed(() => Boolean(busqueda.value || estado.value));

const form = useForm({
  dni: '',
  nombres: '',
  apellidos: '',
  email: '',
  telefono: '',
  direccion: '',
  fecha_nacimiento: '',
  reniec_estado: 'manual',
});

const columns: ColumnDef<EstudianteItem, unknown>[] = [
  { id: 'dni', accessorKey: 'dni', header: 'DNI' },
  { id: 'nombre', accessorFn: (r) => `${r.apellidos}, ${r.nombres}`, header: 'Estudiante' },
  { id: 'contacto', accessorKey: 'email', header: 'Contacto', enableSorting: false },
  { id: 'matriculas_count', accessorKey: 'matriculas_count', header: 'Matrículas' },
  { id: 'estado', accessorKey: 'estado', header: 'Estado' },
  { id: 'acciones', header: '', enableSorting: false, meta: { align: 'right' } },
];

const aplicarFiltros = () => {
  router.get('/admin/estudiantes', { busqueda: busqueda.value || undefined, estado: estado.value || undefined }, { preserveState: true, replace: true });
};

const limpiarFiltros = () => {
  busqueda.value = '';
  estado.value = '';
  aplicarFiltros();
};

const consultarDni = async () => {
  if (!/^\d{8}$/.test(form.dni)) {
    toast.error('Ingresa un DNI válido de 8 dígitos.');
    return;
  }
  consultandoDni.value = true;
  try {
    const res = await apiJson<{ data: { nombres: string; apellidos: string } }>('/api/v1/consultas/dni', {
      method: 'POST',
      body: JSON.stringify({ dni: form.dni }),
    });
    form.nombres = res.data.nombres;
    form.apellidos = res.data.apellidos;
    form.reniec_estado = 'verificado';
    toast.success('Datos obtenidos desde RENIEC / Decolecta.');
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'No se pudo consultar el DNI.');
  } finally {
    consultandoDni.value = false;
  }
};

const guardar = () => {
  form.post('/admin/estudiantes', {
    onSuccess: () => {
      sheetAbierto.value = false;
      form.reset();
    },
  });
};
</script>

<template>
  <Head title="Estudiantes" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Estudiantes"
      descripcion="Registro maestro de estudiantes identificados únicamente con DNI peruano."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Estudiantes' }]"
    >
      <a
        href="/admin/estudiantes/exportar"
        class="inline-flex h-9 items-center gap-2 rounded-[8px] border border-border-strong bg-card px-3.5 text-sm font-medium text-foreground shadow-card hover:bg-accent"
      >
        <Download class="h-4 w-4 text-muted-foreground" /> Excel
      </a>
      <Button v-if="sesion.puede('estudiantes.crear')" @click="sheetAbierto = true">
        <Plus class="h-4 w-4" /> Nuevo estudiante
      </Button>
    </CabeceraPagina>

    <DataTable
      :data="estudiantes.data"
      :columns="columns"
      :paginacion="estudiantes"
      empty-title="No se encontraron estudiantes"
      empty-description="Registra el primer estudiante consultando su DNI en RENIEC o ajusta los filtros de búsqueda."
    >
      <template #toolbar>
        <FilterBar
          v-model="busqueda"
          placeholder="Buscar por DNI, nombres, apellidos o correo..."
          :has-active-filters="hasFilters"
          @submit="aplicarFiltros"
          @clear="limpiarFiltros"
        >
          <Select
            v-model="estado"
            :options="[
              { value: 'activo', label: 'Activos' },
              { value: 'inactivo', label: 'Inactivos' },
            ]"
            allow-empty
            empty-label="Todos los estados"
            placeholder="Estado"
            class="w-44"
            @update:model-value="aplicarFiltros"
          />
        </FilterBar>
      </template>

      <template #cell-dni="{ row }">
        <span class="font-mono text-xs tabular text-foreground">{{ row.dni }}</span>
      </template>

      <template #cell-nombre="{ row }">
        <Link :href="`/admin/estudiantes/${row.id}`" class="flex items-center gap-2.5 group">
          <Avatar :name="`${row.nombres} ${row.apellidos}`" size="sm" />
          <div class="min-w-0">
            <p class="font-medium text-foreground group-hover:text-primary transition-colors truncate">
              {{ row.apellidos }}, {{ row.nombres }}
            </p>
            <p v-if="row.reniec_estado === 'verificado'" class="inline-flex items-center gap-1 text-[10px] font-medium text-success-fg">
              <CheckCircle2 class="h-3 w-3" /> Verificado RENIEC
            </p>
          </div>
        </Link>
      </template>

      <template #cell-contacto="{ row }">
        <div class="text-xs text-muted-foreground space-y-0.5">
          <p class="truncate">{{ row.email || '—' }}</p>
          <p class="font-mono tabular">{{ row.telefono || '—' }}</p>
        </div>
      </template>

      <template #cell-matriculas_count="{ row }">
        <span class="inline-flex items-center justify-center rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular">
          {{ row.matriculas_count }}
        </span>
      </template>

      <template #cell-estado="{ row }">
        <EstadoBadge dominio="general" :valor="row.estado" />
      </template>

      <template #cell-acciones="{ row }">
        <DropdownMenu
          :items="[
            { label: 'Ver ficha', icon: Eye, onSelect: () => router.visit(`/admin/estudiantes/${row.id}`) },
          ]"
        >
          <Button variant="ghost" size="icon" aria-label="Acciones">
            <MoreHorizontal class="h-4 w-4" />
          </Button>
        </DropdownMenu>
      </template>

      <template #empty-actions>
        <Button v-if="sesion.puede('estudiantes.crear')" size="sm" @click="sheetAbierto = true">
          <Plus class="h-4 w-4" /> Registrar estudiante
        </Button>
      </template>
    </DataTable>

    <Sheet
      v-model:open="sheetAbierto"
      title="Nuevo estudiante"
      description="Consulta el DNI en RENIEC (Decolecta) o ingresa los datos manualmente."
    >
      <form id="form-nuevo-estudiante" class="space-y-4" @submit.prevent="guardar">
        <FormField label="DNI (8 dígitos)" for-id="dni" required :error="form.errors.dni">
          <div class="flex gap-2">
            <Input id="dni" v-model="form.dni" maxlength="8" placeholder="12345678" required class="font-mono tabular" />
            <Button type="button" variant="outline" :disabled="consultandoDni" @click="consultarDni">
              <Loader2 v-if="consultandoDni" class="h-4 w-4 animate-spin" />
              <Search v-else class="h-4 w-4" />
              RENIEC
            </Button>
          </div>
          <p v-if="form.reniec_estado === 'verificado'" class="inline-flex items-center gap-1 text-[11px] text-success-fg font-medium mt-1">
            <CheckCircle2 class="h-3.5 w-3.5" /> Nombres autocompletados desde RENIEC
          </p>
        </FormField>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Nombres" for-id="nombres" required :error="form.errors.nombres">
            <Input id="nombres" v-model="form.nombres" required />
          </FormField>
          <FormField label="Apellidos" for-id="apellidos" required :error="form.errors.apellidos">
            <Input id="apellidos" v-model="form.apellidos" required />
          </FormField>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Correo electrónico" for-id="email" :error="form.errors.email">
            <Input id="email" v-model="form.email" type="email" />
          </FormField>
          <FormField label="Teléfono / WhatsApp" for-id="telefono" :error="form.errors.telefono">
            <Input id="telefono" v-model="form.telefono" placeholder="987654321" />
          </FormField>
        </div>

        <FormField label="Fecha de nacimiento" for-id="fecha_nacimiento" :error="form.errors.fecha_nacimiento">
          <Input id="fecha_nacimiento" v-model="form.fecha_nacimiento" type="date" />
        </FormField>

        <FormField label="Dirección" for-id="direccion" :error="form.errors.direccion">
          <Input id="direccion" v-model="form.direccion" />
        </FormField>
      </form>

      <template #footer>
        <Button variant="outline" @click="sheetAbierto = false">Cancelar</Button>
        <Button type="submit" form="form-nuevo-estudiante" :disabled="form.processing">
          Guardar estudiante
        </Button>
      </template>
    </Sheet>
  </PanelLayout>
</template>
