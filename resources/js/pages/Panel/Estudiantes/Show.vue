<script setup lang="ts">
import { ref } from 'vue';
import { Head, Link, router, useForm } from '@inertiajs/vue3';
import { CheckCircle2, MessageCircle, Trash2, FileText, ExternalLink } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import WorkspaceDetail from '@/components/panel/WorkspaceDetail.vue';
import SectionCard from '@/components/panel/SectionCard.vue';
import EmptyState from '@/components/panel/EmptyState.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Select from '@/components/ui/Select.vue';
import FormField from '@/components/ui/FormField.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import Tabs from '@/components/ui/Tabs.vue';
import TabsList from '@/components/ui/TabsList.vue';
import TabsTrigger from '@/components/ui/TabsTrigger.vue';
import TabsContent from '@/components/ui/TabsContent.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import Avatar from '@/components/ui/Avatar.vue';
import { useSesionStore } from '@/stores/sesion';
import { enlaceWhatsapp, formatoFecha, formatoMoneda } from '@/lib/formato';

const props = defineProps<{
  estudiante: {
    id: number;
    dni: string;
    nombres: string;
    apellidos: string;
    email: string | null;
    telefono: string | null;
    direccion: string | null;
    fecha_nacimiento: string | null;
    reniec_estado: string | null;
    estado: string;
    matriculas: Array<{
      id: number;
      codigo: string;
      estado: string;
      fecha_matricula: string;
      monto_total: string;
      monto_pagado: string;
      curso: { nombre: string };
      convocatoria: { codigo: string };
    }>;
    certificados: Array<{ id: string; codigo: string; curso_nombre: string; estado: string; fecha_emision: string }>;
  };
}>();

const sesion = useSesionStore();
const tab = ref('datos');
const confirmarPurga = ref(false);

const form = useForm({
  nombres: props.estudiante.nombres,
  apellidos: props.estudiante.apellidos,
  email: props.estudiante.email || '',
  telefono: props.estudiante.telefono || '',
  direccion: props.estudiante.direccion || '',
  fecha_nacimiento: props.estudiante.fecha_nacimiento?.slice(0, 10) || '',
  estado: props.estudiante.estado,
});

const actualizar = () => form.put(`/admin/estudiantes/${props.estudiante.id}`);

const purgar = () => {
  router.delete(`/admin/estudiantes/${props.estudiante.id}`, {
    onFinish: () => {
      confirmarPurga.value = false;
    },
  });
};
</script>

<template>
  <Head :title="`${estudiante.nombres} ${estudiante.apellidos}`" />
  <PanelLayout>
    <CabeceraPagina
      :titulo="`${estudiante.nombres} ${estudiante.apellidos}`"
      :descripcion="`DNI ${estudiante.dni}`"
      :breadcrumbs="[
        { label: 'Tablero', href: '/admin' },
        { label: 'Estudiantes', href: '/admin/estudiantes' },
        { label: estudiante.dni },
      ]"
    >
      <a
        v-if="estudiante.telefono"
        :href="enlaceWhatsapp(estudiante.telefono, `Hola ${estudiante.nombres}, te escribimos de Horus Group SRL.`)"
        target="_blank"
        rel="noopener"
        class="inline-flex h-9 items-center gap-2 rounded-[8px] border border-border-strong bg-card px-3.5 text-sm font-medium hover:bg-accent"
      >
        <MessageCircle class="h-4 w-4 text-success-fg" /> WhatsApp
      </a>
    </CabeceraPagina>

    <WorkspaceDetail>
      <Tabs v-model="tab">
        <TabsList>
          <TabsTrigger value="datos">Datos personales</TabsTrigger>
          <TabsTrigger value="matriculas">Matrículas ({{ estudiante.matriculas.length }})</TabsTrigger>
          <TabsTrigger value="certificados">Certificados ({{ estudiante.certificados.length }})</TabsTrigger>
        </TabsList>

        <TabsContent value="datos">
          <SectionCard title="Información del estudiante" description="Los cambios aplican a futuras constancias y certificados.">
            <form class="space-y-4" @submit.prevent="actualizar">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Nombres" required :error="form.errors.nombres">
                  <Input v-model="form.nombres" :disabled="!sesion.puede('estudiantes.editar')" required />
                </FormField>
                <FormField label="Apellidos" required :error="form.errors.apellidos">
                  <Input v-model="form.apellidos" :disabled="!sesion.puede('estudiantes.editar')" required />
                </FormField>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Correo electrónico" :error="form.errors.email">
                  <Input v-model="form.email" type="email" :disabled="!sesion.puede('estudiantes.editar')" />
                </FormField>
                <FormField label="Teléfono / WhatsApp" :error="form.errors.telefono">
                  <Input v-model="form.telefono" :disabled="!sesion.puede('estudiantes.editar')" />
                </FormField>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Fecha de nacimiento" :error="form.errors.fecha_nacimiento">
                  <Input v-model="form.fecha_nacimiento" type="date" :disabled="!sesion.puede('estudiantes.editar')" />
                </FormField>
                <FormField label="Estado" :error="form.errors.estado">
                  <Select
                    v-model="form.estado"
                    :disabled="!sesion.puede('estudiantes.editar')"
                    :options="[
                      { value: 'activo', label: 'Activo' },
                      { value: 'inactivo', label: 'Inactivo' },
                    ]"
                  />
                </FormField>
              </div>
              <FormField label="Dirección" :error="form.errors.direccion">
                <Input v-model="form.direccion" :disabled="!sesion.puede('estudiantes.editar')" />
              </FormField>
              <div v-if="sesion.puede('estudiantes.editar')" class="pt-2">
                <Button type="submit" :disabled="form.processing">Guardar cambios</Button>
              </div>
            </form>
          </SectionCard>
        </TabsContent>

        <TabsContent value="matriculas">
          <SectionCard title="Historial de matrículas" body-class="p-0">
            <div v-if="estudiante.matriculas.length > 0" class="divide-y divide-border/80">
              <div v-for="m in estudiante.matriculas" :key="m.id" class="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <Link :href="`/admin/matriculas/${m.id}`" class="font-semibold text-primary hover:underline">{{ m.curso.nombre }}</Link>
                  <p class="text-xs text-muted-foreground font-mono mt-0.5">{{ m.codigo }} · {{ m.convocatoria.codigo }} · {{ formatoFecha(m.fecha_matricula) }}</p>
                </div>
                <div class="flex items-center gap-3">
                  <span class="text-xs font-medium tabular">{{ formatoMoneda(m.monto_pagado) }} / {{ formatoMoneda(m.monto_total) }}</span>
                  <EstadoBadge dominio="matricula" :valor="m.estado" />
                </div>
              </div>
            </div>
            <EmptyState v-else title="Sin matrículas" description="Este estudiante aún no tiene inscripciones registradas." />
          </SectionCard>
        </TabsContent>

        <TabsContent value="certificados">
          <SectionCard title="Certificados emitidos" body-class="p-0">
            <div v-if="estudiante.certificados.length > 0" class="divide-y divide-border/80">
              <div v-for="c in estudiante.certificados" :key="c.id" class="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <p class="font-semibold text-foreground">{{ c.curso_nombre }}</p>
                  <p class="text-xs text-muted-foreground font-mono mt-0.5">{{ c.codigo }} · {{ formatoFecha(c.fecha_emision) }}</p>
                </div>
                <div class="flex items-center gap-3">
                  <EstadoBadge dominio="certificado" :valor="c.estado" />
                  <a :href="`/admin/certificados/${c.id}/pdf`" target="_blank" class="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                    <FileText class="h-3.5 w-3.5" /> PDF
                  </a>
                  <a :href="`/verificar/${c.codigo}`" target="_blank" class="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary">
                    <ExternalLink class="h-3.5 w-3.5" /> QR
                  </a>
                </div>
              </div>
            </div>
            <EmptyState v-else title="Sin certificados" description="Los certificados emitidos desde una matrícula sin deuda aparecerán aquí." />
          </SectionCard>
        </TabsContent>
      </Tabs>

      <template #aside>
        <SectionCard>
          <div class="flex items-center gap-3 mb-4">
            <Avatar :name="`${estudiante.nombres} ${estudiante.apellidos}`" size="lg" />
            <div class="min-w-0">
              <p class="font-semibold text-foreground truncate">{{ estudiante.nombres }} {{ estudiante.apellidos }}</p>
              <p class="text-xs font-mono text-muted-foreground">DNI {{ estudiante.dni }}</p>
            </div>
          </div>
          <div class="space-y-2.5 text-xs border-t border-border pt-3">
            <div class="flex items-center justify-between">
              <span class="text-muted-foreground">Estado</span>
              <EstadoBadge dominio="general" :valor="estudiante.estado" />
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted-foreground">Origen de datos</span>
              <span v-if="estudiante.reniec_estado === 'verificado'" class="inline-flex items-center gap-1 font-medium text-success-fg">
                <CheckCircle2 class="h-3.5 w-3.5" /> RENIEC
              </span>
              <span v-else class="font-medium text-foreground">Manual</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted-foreground">Matrículas</span>
              <span class="font-semibold tabular">{{ estudiante.matriculas.length }}</span>
            </div>
            <div class="flex items-center justify-between">
              <span class="text-muted-foreground">Certificados</span>
              <span class="font-semibold tabular">{{ estudiante.certificados.length }}</span>
            </div>
          </div>
        </SectionCard>

        <SectionCard v-if="sesion.puede('estudiantes.eliminar')" class="border-danger-solid/25">
          <h3 class="text-xs font-semibold uppercase tracking-wider text-danger-fg mb-1.5">Zona de peligro</h3>
          <p class="text-xs text-muted-foreground mb-3">
            Elimina definitivamente al estudiante junto con todas sus matrículas, pagos, comprobantes y certificados.
          </p>
          <Button variant="destructive" size="sm" class="w-full" @click="confirmarPurga = true">
            <Trash2 class="h-4 w-4" /> Eliminar definitivamente
          </Button>
        </SectionCard>
      </template>
    </WorkspaceDetail>

    <ConfirmDialog
      v-model:open="confirmarPurga"
      title="Eliminar estudiante definitivamente"
      :description="`Esta acción es irreversible y borrará todo el historial académico, financiero y certificados de ${estudiante.nombres} ${estudiante.apellidos}.`"
      confirm-label="Eliminar para siempre"
      destructive
      :confirm-text="estudiante.dni"
      :confirm-text-label="`Escribe el DNI ${estudiante.dni} para confirmar`"
      @confirm="purgar"
    />
  </PanelLayout>
</template>
