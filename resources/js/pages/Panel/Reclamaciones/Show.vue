<script setup lang="ts">
import { computed } from 'vue';
import { Head, useForm } from '@inertiajs/vue3';
import { FileText, Clock, CheckCircle2, AlertTriangle } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import WorkspaceDetail from '@/components/panel/WorkspaceDetail.vue';
import SectionCard from '@/components/panel/SectionCard.vue';
import Button from '@/components/ui/Button.vue';
import Textarea from '@/components/ui/Textarea.vue';
import Select from '@/components/ui/Select.vue';
import FormField from '@/components/ui/FormField.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { formatoFecha, formatoMoneda } from '@/lib/formato';
import { useSesionStore } from '@/stores/sesion';

const props = defineProps<{
  reclamacion: {
    identificador: string;
    codigo: string;
    tipo: string;
    consumidor_nombre: string;
    consumidor_documento_tipo: string;
    consumidor_documento: string;
    consumidor_email: string;
    consumidor_telefono: string | null;
    consumidor_direccion: string | null;
    es_menor: boolean;
    apoderado_nombre: string | null;
    bien_tipo: string;
    monto_reclamado: string | null;
    bien_descripcion: string;
    detalle: string;
    pedido: string;
    respuesta: string | null;
    estado: string;
    fecha_limite: string;
    respondida_at: string | null;
    historial: Array<{
      id: number;
      accion: string;
      nota: string | null;
      created_at: string;
      user: { name: string } | null;
    }>;
  };
}>();

const sesion = useSesionStore();
const form = useForm({
  respuesta: props.reclamacion.respuesta || '',
  estado: props.reclamacion.estado === 'recibida' ? 'respondida' : props.reclamacion.estado,
});

const diasRestantes = computed(() => {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const limite = new Date(props.reclamacion.fecha_limite + 'T00:00:00');
  return Math.ceil((limite.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
});

const guardar = () => form.post(`/admin/reclamaciones/${props.reclamacion.identificador}/responder`);
</script>

<template>
  <Head :title="`Reclamación ${reclamacion.codigo}`" />
  <PanelLayout>
    <CabeceraPagina
      :titulo="`Hoja ${reclamacion.codigo}`"
      :descripcion="`${reclamacion.tipo === 'reclamo' ? 'Reclamo' : 'Queja'} · Plazo límite ${formatoFecha(reclamacion.fecha_limite)}`"
      :breadcrumbs="[
        { label: 'Tablero', href: '/admin' },
        { label: 'Reclamaciones', href: '/admin/reclamaciones' },
        { label: reclamacion.codigo },
      ]"
    >
      <a
        :href="`/admin/reclamaciones/${reclamacion.identificador}/pdf`"
        target="_blank"
        class="inline-flex h-9 items-center gap-2 rounded-[8px] border border-border-strong bg-card px-3.5 text-sm font-medium shadow-card hover:bg-accent"
      >
        <FileText class="h-4 w-4 text-muted-foreground" /> Hoja PDF
      </a>
    </CabeceraPagina>

    <WorkspaceDetail>
      <SectionCard title="Detalle de la hoja" description="Información presentada por el consumidor.">
        <div class="space-y-5 text-sm">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-[9px] border border-border bg-muted/30 p-4 text-xs">
            <div class="space-y-1">
              <p class="font-semibold text-foreground uppercase tracking-wider text-[10px]">Consumidor</p>
              <p class="text-sm font-semibold text-foreground">{{ reclamacion.consumidor_nombre }}</p>
              <p class="font-mono text-muted-foreground">{{ reclamacion.consumidor_documento_tipo }} {{ reclamacion.consumidor_documento }}</p>
              <p class="text-muted-foreground">{{ reclamacion.consumidor_email }}</p>
              <p v-if="reclamacion.consumidor_telefono" class="text-muted-foreground">{{ reclamacion.consumidor_telefono }}</p>
              <p v-if="reclamacion.es_menor" class="text-warning-fg font-medium">Menor · Apoderado: {{ reclamacion.apoderado_nombre }}</p>
            </div>
            <div class="space-y-1">
              <p class="font-semibold text-foreground uppercase tracking-wider text-[10px]">Bien contratado</p>
              <p class="capitalize font-medium text-foreground">{{ reclamacion.bien_tipo }}</p>
              <p v-if="reclamacion.monto_reclamado !== null" class="font-semibold tabular text-foreground">
                Monto reclamado: {{ formatoMoneda(reclamacion.monto_reclamado) }}
              </p>
              <p class="text-muted-foreground">{{ reclamacion.bien_descripcion }}</p>
            </div>
          </div>

          <div>
            <p class="text-xs font-semibold uppercase tracking-wider text-subtle-foreground mb-1.5">Detalle</p>
            <p class="whitespace-pre-line text-foreground leading-relaxed">{{ reclamacion.detalle }}</p>
          </div>
          <div>
            <p class="text-xs font-semibold uppercase tracking-wider text-subtle-foreground mb-1.5">Pedido del consumidor</p>
            <p class="whitespace-pre-line text-foreground leading-relaxed">{{ reclamacion.pedido }}</p>
          </div>
        </div>
      </SectionCard>

      <SectionCard v-if="sesion.puede('reclamaciones.responder')" title="Respuesta formal">
        <form class="space-y-4" @submit.prevent="guardar">
          <FormField label="Estado" required :error="form.errors.estado">
            <Select
              v-model="form.estado"
              :options="[
                { value: 'en_revision', label: 'En revisión' },
                { value: 'respondida', label: 'Respondida' },
                { value: 'cerrada', label: 'Cerrada' },
              ]"
            />
          </FormField>
          <FormField label="Respuesta al consumidor" required :error="form.errors.respuesta">
            <Textarea v-model="form.respuesta" :rows="6" required />
          </FormField>
          <Button type="submit" :disabled="form.processing">Guardar respuesta</Button>
        </form>
      </SectionCard>

      <template #aside>
        <SectionCard title="Estado y plazo legal">
          <div class="space-y-3 text-xs">
            <div class="flex items-center justify-between">
              <span class="text-muted-foreground">Estado</span>
              <EstadoBadge dominio="reclamacion" :valor="reclamacion.estado" />
            </div>
            <div
              :class="[
                'flex items-center gap-2 rounded-[9px] p-3 font-medium',
                reclamacion.estado === 'respondida' || reclamacion.estado === 'cerrada'
                  ? 'bg-success-bg text-success-fg'
                  : diasRestantes <= 3
                    ? 'bg-danger-bg text-danger-fg'
                    : 'bg-warning-bg text-warning-fg',
              ]"
            >
              <CheckCircle2 v-if="reclamacion.estado === 'respondida' || reclamacion.estado === 'cerrada'" class="h-4 w-4 shrink-0" />
              <AlertTriangle v-else-if="diasRestantes <= 3" class="h-4 w-4 shrink-0" />
              <Clock v-else class="h-4 w-4 shrink-0" />
              <span v-if="reclamacion.estado === 'respondida' || reclamacion.estado === 'cerrada'">
                Atendida {{ reclamacion.respondida_at ? formatoFecha(reclamacion.respondida_at) : '' }}
              </span>
              <span v-else-if="diasRestantes < 0">Plazo vencido hace {{ Math.abs(diasRestantes) }} día(s)</span>
              <span v-else>Vence en {{ diasRestantes }} día(s) ({{ formatoFecha(reclamacion.fecha_limite) }})</span>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Línea de tiempo">
          <ol v-if="reclamacion.historial.length > 0" class="space-y-3 border-l-2 border-border pl-4 text-xs">
            <li v-for="h in reclamacion.historial" :key="h.id" class="relative space-y-0.5">
              <span class="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-card" />
              <p class="font-semibold text-foreground capitalize">{{ h.accion.replace(/_/g, ' ') }}</p>
              <p v-if="h.nota" class="text-muted-foreground line-clamp-3">{{ h.nota }}</p>
              <p class="text-[10px] text-subtle-foreground">{{ h.user?.name || 'Sistema' }} · {{ formatoFecha(h.created_at) }}</p>
            </li>
          </ol>
          <p v-else class="text-xs text-muted-foreground">Sin movimientos registrados.</p>
        </SectionCard>
      </template>
    </WorkspaceDetail>
  </PanelLayout>
</template>
