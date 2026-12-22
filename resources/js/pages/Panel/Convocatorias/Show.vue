<script setup lang="ts">
import { ref } from 'vue';
import { Head, Link, router, useForm } from '@inertiajs/vue3';
import { Plus, Trash2, Eye, EyeOff, Copy, ExternalLink, Lock } from 'lucide-vue-next';
import { toast } from 'vue-sonner';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import WorkspaceDetail from '@/components/panel/WorkspaceDetail.vue';
import SectionCard from '@/components/panel/SectionCard.vue';
import EmptyState from '@/components/panel/EmptyState.vue';
import RejillaCupos from '@/components/panel/RejillaCupos.vue';
import Progress from '@/components/ui/Progress.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Select from '@/components/ui/Select.vue';
import FormField from '@/components/ui/FormField.vue';
import Tabs from '@/components/ui/Tabs.vue';
import TabsList from '@/components/ui/TabsList.vue';
import TabsTrigger from '@/components/ui/TabsTrigger.vue';
import TabsContent from '@/components/ui/TabsContent.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { apiJson } from '@/lib/api';
import { formatoFecha } from '@/lib/formato';
import { useSesionStore } from '@/stores/sesion';

const props = defineProps<{
  convocatoria: {
    identificador: string;
    codigo: string;
    nombre: string;
    modalidad: string;
    estado: string;
    fecha_inicio: string;
    fecha_fin: string;
    cupos_maximos: number;
    cupos_ocupados: number;
    curso: { nombre: string };
    horarios: Array<{ dia: string; hora_inicio: string; hora_fin: string }>;
    matriculas: Array<{ id: number; codigo: string; estado: string; estudiante: { dni: string; nombres: string; apellidos: string } }>;
  };
  tiene_enlace_virtual?: boolean;
}>();

const sesion = useSesionStore();
const tab = ref('matriculados');
const enlaceRevelado = ref<string | null>(null);
const revelando = ref(false);

const diasOptions = [
  { value: 'lunes', label: 'Lunes' },
  { value: 'martes', label: 'Martes' },
  { value: 'miercoles', label: 'Miércoles' },
  { value: 'jueves', label: 'Jueves' },
  { value: 'viernes', label: 'Viernes' },
  { value: 'sabado', label: 'Sábado' },
  { value: 'domingo', label: 'Domingo' },
];

const horariosForm = useForm({
  horarios: props.convocatoria.horarios.map((h) => ({
    dia: h.dia,
    hora_inicio: h.hora_inicio.slice(0, 5),
    hora_fin: h.hora_fin.slice(0, 5),
  })),
});

const enlaceForm = useForm({
  enlace_virtual: '',
});

const agregarHorario = () => {
  horariosForm.horarios.push({ dia: 'lunes', hora_inicio: '19:00', hora_fin: '21:00' });
};

const quitarHorario = (idx: number) => {
  horariosForm.horarios.splice(idx, 1);
};

const guardarHorarios = () => {
  horariosForm.put(`/admin/convocatorias/${props.convocatoria.identificador}/horarios`);
};

const cambiarEstado = (estado: string) => {
  router.post(`/admin/convocatorias/${props.convocatoria.identificador}/estado`, { estado });
};

const revelarEnlace = async () => {
  if (enlaceRevelado.value !== null) {
    enlaceRevelado.value = null;
    return;
  }
  revelando.value = true;
  try {
    const res = await apiJson<{ enlace_virtual: string | null }>(
      `/admin/convocatorias/${props.convocatoria.identificador}/enlace-virtual`
    );
    enlaceRevelado.value = res.enlace_virtual || '';
    enlaceForm.enlace_virtual = res.enlace_virtual || '';
  } catch (e) {
    toast.error(e instanceof Error ? e.message : 'No se pudo obtener el enlace.');
  } finally {
    revelando.value = false;
  }
};

const copiarEnlace = async () => {
  if (!enlaceRevelado.value) return;
  await navigator.clipboard.writeText(enlaceRevelado.value);
  toast.success('Enlace copiado al portapapeles.');
};

const guardarEnlace = () => {
  enlaceForm.put(`/admin/convocatorias/${props.convocatoria.identificador}/enlace-virtual`, {
    onSuccess: () => {
      enlaceRevelado.value = enlaceForm.enlace_virtual || null;
    },
  });
};
</script>

<template>
  <Head :title="convocatoria.nombre" />
  <PanelLayout>
    <CabeceraPagina
      :titulo="convocatoria.nombre"
      :descripcion="`${convocatoria.codigo} · ${convocatoria.curso.nombre}`"
      :breadcrumbs="[
        { label: 'Tablero', href: '/admin' },
        { label: 'Convocatorias', href: '/admin/convocatorias' },
        { label: convocatoria.codigo },
      ]"
    >
      <a
        :href="`/edicion/${convocatoria.codigo}`"
        target="_blank"
        class="inline-flex h-9 items-center gap-2 rounded-[8px] border border-border-strong bg-card px-3.5 text-sm font-medium hover:bg-accent"
      >
        <ExternalLink class="h-4 w-4 text-primary" /> Cronograma público
      </a>
    </CabeceraPagina>

    <WorkspaceDetail>
      <Tabs v-model="tab">
        <TabsList>
          <TabsTrigger value="matriculados">Matriculados ({{ convocatoria.matriculas.length }})</TabsTrigger>
          <TabsTrigger value="horarios">Horarios ({{ convocatoria.horarios.length }})</TabsTrigger>
          <TabsTrigger v-if="convocatoria.modalidad === 'virtual' && sesion.puede('convocatorias.editar')" value="enlace">
            Enlace virtual
          </TabsTrigger>
        </TabsList>

        <TabsContent value="matriculados">
          <SectionCard title="Estudiantes matriculados" body-class="p-0">
            <div v-if="convocatoria.matriculas.length > 0" class="divide-y divide-border/80">
              <Link
                v-for="m in convocatoria.matriculas"
                :key="m.id"
                :href="`/admin/matriculas/${m.id}`"
                class="px-5 py-3.5 flex items-center justify-between gap-3 text-sm hover:bg-accent/45 transition-colors"
              >
                <div>
                  <p class="font-medium text-foreground">{{ m.estudiante.apellidos }}, {{ m.estudiante.nombres }}</p>
                  <p class="text-xs text-muted-foreground font-mono">DNI {{ m.estudiante.dni }} · {{ m.codigo }}</p>
                </div>
                <EstadoBadge dominio="matricula" :valor="m.estado" />
              </Link>
            </div>
            <EmptyState v-else title="Sin estudiantes aún" description="Matricula estudiantes en esta edición desde la sección de Matrículas." />
          </SectionCard>
        </TabsContent>

        <TabsContent value="horarios">
          <SectionCard title="Horarios semanales" description="Se muestran públicamente en el cronograma de la edición.">
            <template #actions>
              <Button v-if="sesion.puede('convocatorias.editar')" size="sm" variant="outline" @click="agregarHorario">
                <Plus class="h-3.5 w-3.5" /> Agregar día
              </Button>
            </template>

            <form class="space-y-3" @submit.prevent="guardarHorarios">
              <div v-if="horariosForm.horarios.length === 0" class="py-6 text-center text-xs text-muted-foreground">
                No hay horarios configurados.
              </div>
              <div
                v-for="(h, idx) in horariosForm.horarios"
                :key="idx"
                class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center rounded-[9px] border border-border bg-muted/30 p-2.5"
              >
                <div class="sm:col-span-4">
                  <Select v-model="h.dia" :options="diasOptions" :disabled="!sesion.puede('convocatorias.editar')" />
                </div>
                <div class="sm:col-span-3">
                  <Input v-model="h.hora_inicio" type="time" required :disabled="!sesion.puede('convocatorias.editar')" />
                </div>
                <div class="sm:col-span-3">
                  <Input v-model="h.hora_fin" type="time" required :disabled="!sesion.puede('convocatorias.editar')" />
                </div>
                <div class="sm:col-span-2 flex justify-end">
                  <Button
                    v-if="sesion.puede('convocatorias.editar')"
                    type="button"
                    variant="ghost"
                    size="icon"
                    class="text-danger-fg hover:bg-danger-bg"
                    aria-label="Quitar horario"
                    @click="quitarHorario(idx)"
                  >
                    <Trash2 class="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <p v-if="horariosForm.errors.horarios" class="text-xs text-danger-fg">{{ horariosForm.errors.horarios }}</p>
              <div v-if="sesion.puede('convocatorias.editar') && horariosForm.horarios.length > 0" class="pt-2">
                <Button type="submit" :disabled="horariosForm.processing">Guardar horarios</Button>
              </div>
            </form>
          </SectionCard>
        </TabsContent>

        <TabsContent v-if="convocatoria.modalidad === 'virtual' && sesion.puede('convocatorias.editar')" value="enlace">
          <SectionCard title="Enlace virtual privado" description="Cifrado en reposo. Cada consulta queda registrada en auditoría.">
            <div class="space-y-4">
              <div class="flex flex-wrap items-center gap-2 rounded-[9px] border border-border bg-muted/40 p-3 text-xs">
                <Lock class="h-4 w-4 text-primary shrink-0" />
                <span v-if="enlaceRevelado !== null" class="font-mono break-all flex-1 text-foreground">
                  {{ enlaceRevelado || '(sin enlace configurado)' }}
                </span>
                <span v-else class="flex-1 text-muted-foreground">
                  {{ tiene_enlace_virtual ? 'Hay un enlace cifrado guardado.' : 'No hay enlace virtual configurado.' }}
                </span>
                <Button size="sm" variant="outline" :disabled="revelando" @click="revelarEnlace">
                  <EyeOff v-if="enlaceRevelado !== null" class="h-3.5 w-3.5" />
                  <Eye v-else class="h-3.5 w-3.5" />
                  {{ enlaceRevelado !== null ? 'Ocultar' : 'Revelar' }}
                </Button>
                <Button v-if="enlaceRevelado" size="sm" variant="outline" @click="copiarEnlace">
                  <Copy class="h-3.5 w-3.5" /> Copiar
                </Button>
              </div>

              <form class="space-y-3" @submit.prevent="guardarEnlace">
                <FormField label="Nuevo enlace virtual (reemplaza el actual)" :error="enlaceForm.errors.enlace_virtual">
                  <Input v-model="enlaceForm.enlace_virtual" type="url" placeholder="https://meet.google.com/..." />
                </FormField>
                <Button type="submit" :disabled="enlaceForm.processing">Actualizar enlace</Button>
              </form>
            </div>
          </SectionCard>
        </TabsContent>
      </Tabs>

      <template #aside>
        <SectionCard title="Ocupación y fechas">
          <div class="space-y-4">
            <div class="flex items-center justify-between">
              <span class="text-xs text-muted-foreground">Estado</span>
              <EstadoBadge dominio="convocatoria" :valor="convocatoria.estado" />
            </div>
            <div class="space-y-2">
              <RejillaCupos :ocupados="convocatoria.cupos_ocupados" :maximos="convocatoria.cupos_maximos" />
              <Progress :value="convocatoria.cupos_ocupados" :max="convocatoria.cupos_maximos" />
            </div>
            <div class="space-y-1.5 text-xs border-t border-border pt-3">
              <div class="flex justify-between"><span class="text-muted-foreground">Inicio</span><span class="font-medium tabular">{{ formatoFecha(convocatoria.fecha_inicio) }}</span></div>
              <div class="flex justify-between"><span class="text-muted-foreground">Fin</span><span class="font-medium tabular">{{ formatoFecha(convocatoria.fecha_fin) }}</span></div>
              <div class="flex justify-between"><span class="text-muted-foreground">Modalidad</span><span class="font-medium capitalize">{{ convocatoria.modalidad }}</span></div>
            </div>
            <div v-if="sesion.puede('convocatorias.cerrar')" class="pt-2 border-t border-border space-y-2">
              <p class="text-[11px] font-semibold uppercase tracking-wider text-subtle-foreground">Cambiar estado</p>
              <div class="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" @click="cambiarEstado('abierta')">Abrir</Button>
                <Button size="sm" variant="outline" @click="cambiarEstado('en_curso')">En curso</Button>
                <Button size="sm" variant="outline" @click="cambiarEstado('finalizada')">Finalizar</Button>
                <Button size="sm" variant="ghost" class="text-danger-fg" @click="cambiarEstado('cancelada')">Cancelar</Button>
              </div>
            </div>
          </div>
        </SectionCard>
      </template>
    </WorkspaceDetail>
  </PanelLayout>
</template>
