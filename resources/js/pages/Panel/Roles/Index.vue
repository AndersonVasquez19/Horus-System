<script setup lang="ts">
import { computed, ref } from 'vue';
import { Head, router } from '@inertiajs/vue3';
import { Lock, Search, Save } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import SectionCard from '@/components/panel/SectionCard.vue';
import Button from '@/components/ui/Button.vue';
import Switch from '@/components/ui/Switch.vue';
import Tabs from '@/components/ui/Tabs.vue';
import TabsList from '@/components/ui/TabsList.vue';
import TabsTrigger from '@/components/ui/TabsTrigger.vue';
import { useSesionStore } from '@/stores/sesion';

const props = defineProps<{
  roles: Array<{ id: number; name: string; permissions: Array<{ id: number; name: string }> }>;
  permisos: string[];
}>();

const sesion = useSesionStore();
const roleActivo = ref(String(props.roles[0]?.id ?? ''));
const filtro = ref('');

const criticalPerms = ['usuarios.ver', 'usuarios.asignar-roles', 'roles.ver', 'roles.editar'];

const seleccionados = ref<Record<number, Set<string>>>(
  Object.fromEntries(props.roles.map((r) => [r.id, new Set(r.permissions.map((p) => p.name))]))
);

const roleActual = computed(() => props.roles.find((r) => String(r.id) === roleActivo.value));

const grupos = computed(() => {
  const map: Record<string, string[]> = {};
  const q = filtro.value.trim().toLowerCase();
  for (const p of props.permisos) {
    if (q && !p.toLowerCase().includes(q)) continue;
    const mod = p.split('.')[0] || 'general';
    (map[mod] ??= []).push(p);
  }
  return Object.entries(map).map(([modulo, items]) => ({ modulo, items }));
});

const estaActivo = (roleId: number, perm: string) => seleccionados.value[roleId]?.has(perm) ?? false;

const estaBloqueado = (roleName: string, perm: string) => roleName === 'admin' && criticalPerms.includes(perm);

const toggle = (roleId: number, roleName: string, perm: string, val: boolean) => {
  if (estaBloqueado(roleName, perm)) return;
  const set = seleccionados.value[roleId];
  if (!set) return;
  if (val) set.add(perm);
  else set.delete(perm);
};

const guardar = () => {
  if (!roleActual.value) return;
  const perms = Array.from(seleccionados.value[roleActual.value.id] ?? []);
  router.put(`/admin/roles/${roleActual.value.id}`, { permissions: perms }, { preserveScroll: true });
};
</script>

<template>
  <Head title="Roles y permisos" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Roles y permisos"
      descripcion="Matriz interactiva agrupada por módulo. Los permisos críticos del rol admin están protegidos."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Roles y permisos' }]"
    >
      <Button v-if="sesion.puede('roles.editar') && roleActual" @click="guardar">
        <Save class="h-4 w-4" /> Guardar permisos de «{{ roleActual.name }}»
      </Button>
    </CabeceraPagina>

    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
      <Tabs v-model="roleActivo">
        <TabsList>
          <TabsTrigger v-for="r in roles" :key="r.id" :value="String(r.id)" class="capitalize">
            {{ r.name }} ({{ seleccionados[r.id]?.size ?? 0 }})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div class="relative w-full sm:w-72">
        <Search class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          v-model="filtro"
          type="text"
          placeholder="Filtrar permisos..."
          class="flex h-9 w-full rounded-[8px] border border-border-strong bg-card pl-9 pr-3 text-sm shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>
    </div>

    <div v-if="roleActual" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <SectionCard
        v-for="g in grupos"
        :key="g.modulo"
        :title="g.modulo.charAt(0).toUpperCase() + g.modulo.slice(1)"
        body-class="p-0"
      >
        <div class="divide-y divide-border/70">
          <div
            v-for="perm in g.items"
            :key="perm"
            class="flex items-center justify-between gap-3 px-5 py-2.5 text-xs"
          >
            <div class="min-w-0 flex items-center gap-1.5">
              <Lock v-if="estaBloqueado(roleActual.name, perm)" class="h-3.5 w-3.5 shrink-0 text-warning-fg" />
              <span class="font-mono text-foreground truncate">{{ perm }}</span>
            </div>
            <Switch
              :model-value="estaActivo(roleActual.id, perm)"
              :disabled="!sesion.puede('roles.editar') || estaBloqueado(roleActual.name, perm)"
              :aria-label="perm"
              @update:model-value="(v) => toggle(roleActual!.id, roleActual!.name, perm, v)"
            />
          </div>
        </div>
      </SectionCard>
    </div>
  </PanelLayout>
</template>
