<script setup lang="ts">
import { ref } from 'vue';
import { Head, router, useForm } from '@inertiajs/vue3';
import type { ColumnDef } from '@tanstack/vue-table';
import { Plus, MoreHorizontal, Pencil, Trash2 } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import DataTable from '@/components/panel/DataTable.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Select from '@/components/ui/Select.vue';
import Sheet from '@/components/ui/Sheet.vue';
import FormField from '@/components/ui/FormField.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import DropdownMenu from '@/components/ui/DropdownMenu.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import Avatar from '@/components/ui/Avatar.vue';
import { useSesionStore } from '@/stores/sesion';
import type { Paginacion as PagType } from '@/types';

interface UserItem {
  id: number;
  name: string;
  email: string;
  estado: string;
  roles: Array<{ id: number; name: string }>;
}

const props = defineProps<{
  usuarios: PagType<UserItem>;
  roles: Array<{ id: number; name: string }>;
}>();

const sesion = useSesionStore();
const crearOpen = ref(false);
const editando = ref<UserItem | null>(null);
const eliminarTarget = ref<UserItem | null>(null);

const columns: ColumnDef<UserItem, unknown>[] = [
  { id: 'name', accessorKey: 'name', header: 'Usuario' },
  { id: 'rol', accessorFn: (r) => r.roles[0]?.name || 'sin rol', header: 'Rol' },
  { id: 'estado', accessorKey: 'estado', header: 'Estado' },
  { id: 'acciones', header: '', enableSorting: false, meta: { align: 'right' } },
];

const crearForm = useForm({
  name: '',
  email: '',
  password: '',
  role: props.roles[0]?.name || 'secretaria',
});

const editForm = useForm({
  name: '',
  estado: 'activo',
  role: '',
});

const abrirEditar = (u: UserItem) => {
  editando.value = u;
  editForm.name = u.name;
  editForm.estado = u.estado;
  editForm.role = u.roles[0]?.name || '';
  editForm.clearErrors();
};

const guardarNuevo = () => {
  crearForm.post('/admin/usuarios', {
    onSuccess: () => {
      crearOpen.value = false;
      crearForm.reset('name', 'email', 'password');
    },
  });
};

const guardarEdicion = () => {
  if (!editando.value) return;
  editForm.put(`/admin/usuarios/${editando.value.id}`, {
    onSuccess: () => { editando.value = null; },
  });
};

const confirmarEliminar = () => {
  if (!eliminarTarget.value) return;
  router.delete(`/admin/usuarios/${eliminarTarget.value.id}`, {
    onFinish: () => { eliminarTarget.value = null; },
  });
};
</script>

<template>
  <Head title="Usuarios" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Usuarios"
      descripcion="Gestión de cuentas internas y asignación de roles de personal."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Usuarios' }]"
    >
      <Button v-if="sesion.puede('usuarios.crear')" @click="crearOpen = true">
        <Plus class="h-4 w-4" /> Nuevo usuario
      </Button>
    </CabeceraPagina>

    <DataTable :data="usuarios.data" :columns="columns" :paginacion="usuarios" empty-title="Sin usuarios">
      <template #cell-name="{ row }">
        <div class="flex items-center gap-2.5">
          <Avatar :name="row.name" size="sm" />
          <div class="min-w-0">
            <p class="font-medium text-foreground truncate">{{ row.name }}</p>
            <p class="text-xs text-muted-foreground truncate">{{ row.email }}</p>
          </div>
        </div>
      </template>

      <template #cell-rol="{ row }">
        <span class="inline-flex rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium capitalize text-primary">
          {{ row.roles[0]?.name || 'Visitante' }}
        </span>
      </template>

      <template #cell-estado="{ row }"><EstadoBadge dominio="general" :valor="row.estado" /></template>

      <template #cell-acciones="{ row }">
        <DropdownMenu
          :items="[
            ...(sesion.puede('usuarios.editar')
              ? [{ label: 'Editar usuario', icon: Pencil, onSelect: () => abrirEditar(row) }]
              : []),
            ...(sesion.puede('usuarios.eliminar') && row.id !== sesion.user?.id
              ? [{ label: 'Eliminar', icon: Trash2, destructive: true, separatorBefore: true, onSelect: () => { eliminarTarget = row; } }]
              : []),
          ]"
        >
          <Button variant="ghost" size="icon" aria-label="Acciones"><MoreHorizontal class="h-4 w-4" /></Button>
        </DropdownMenu>
      </template>
    </DataTable>

    <Sheet v-model:open="crearOpen" title="Nuevo usuario" description="El sistema impide dejar el panel sin un administrador activo.">
      <form id="form-crear-usuario" class="space-y-4" @submit.prevent="guardarNuevo">
        <FormField label="Nombre completo" required :error="crearForm.errors.name"><Input v-model="crearForm.name" required /></FormField>
        <FormField label="Correo electrónico" required :error="crearForm.errors.email"><Input v-model="crearForm.email" type="email" required /></FormField>
        <FormField label="Contraseña" required :error="crearForm.errors.password"><Input v-model="crearForm.password" type="password" required /></FormField>
        <FormField label="Rol" required :error="crearForm.errors.role">
          <Select v-model="crearForm.role" :options="roles.map((r) => ({ value: r.name, label: r.name }))" />
        </FormField>
      </form>
      <template #footer>
        <Button variant="outline" @click="crearOpen = false">Cancelar</Button>
        <Button type="submit" form="form-crear-usuario" :disabled="crearForm.processing">Crear usuario</Button>
      </template>
    </Sheet>

    <Sheet :open="editando !== null" title="Editar usuario" @update:open="(v) => { if (!v) editando = null; }">
      <form id="form-editar-usuario" class="space-y-4" @submit.prevent="guardarEdicion">
        <FormField label="Nombre completo" required :error="editForm.errors.name"><Input v-model="editForm.name" required /></FormField>
        <FormField label="Estado" :error="editForm.errors.estado">
          <Select
            v-model="editForm.estado"
            :options="[
              { value: 'activo', label: 'Activo' },
              { value: 'suspendido', label: 'Suspendido' },
              { value: 'inactivo', label: 'Inactivo' },
            ]"
          />
        </FormField>
        <FormField v-if="sesion.puede('usuarios.asignar-roles')" label="Rol" :error="editForm.errors.role">
          <Select v-model="editForm.role" :options="roles.map((r) => ({ value: r.name, label: r.name }))" />
        </FormField>
        <p v-if="(editForm.errors as Record<string, string>).admin" class="text-xs font-medium text-danger-fg">
          {{ (editForm.errors as Record<string, string>).admin }}
        </p>
      </form>
      <template #footer>
        <Button variant="outline" @click="editando = null">Cancelar</Button>
        <Button type="submit" form="form-editar-usuario" :disabled="editForm.processing">Guardar cambios</Button>
      </template>
    </Sheet>

    <ConfirmDialog
      :open="eliminarTarget !== null"
      title="Eliminar usuario"
      :description="`¿Eliminar la cuenta de ${eliminarTarget?.name || ''}?`"
      confirm-label="Eliminar"
      destructive
      @update:open="(v) => { if (!v) eliminarTarget = null; }"
      @confirm="confirmarEliminar"
    />
  </PanelLayout>
</template>
