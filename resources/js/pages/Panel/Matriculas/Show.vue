<script setup lang="ts">
import { computed, ref } from 'vue';
import { Head, Link, router, useForm } from '@inertiajs/vue3';
import {
  FileText, Award, Plus, MessageCircle, Users, Paperclip,
  Ban, RotateCcw, CheckCircle2, XCircle, ExternalLink,
} from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import WorkspaceDetail from '@/components/panel/WorkspaceDetail.vue';
import SectionCard from '@/components/panel/SectionCard.vue';
import EmptyState from '@/components/panel/EmptyState.vue';
import Progress from '@/components/ui/Progress.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import Textarea from '@/components/ui/Textarea.vue';
import Select from '@/components/ui/Select.vue';
import Switch from '@/components/ui/Switch.vue';
import Sheet from '@/components/ui/Sheet.vue';
import FormField from '@/components/ui/FormField.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import Tabs from '@/components/ui/Tabs.vue';
import TabsList from '@/components/ui/TabsList.vue';
import TabsTrigger from '@/components/ui/TabsTrigger.vue';
import TabsContent from '@/components/ui/TabsContent.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { enlaceWhatsapp, formatoFecha, formatoMoneda } from '@/lib/formato';
import { useSesionStore } from '@/stores/sesion';

const props = defineProps<{
  matricula: {
    id: number;
    codigo: string;
    estado: string;
    fecha_matricula: string;
    monto_total: string;
    monto_pagado: string;
    motivo_anulacion: string | null;
    estudiante: { id: number; dni: string; nombres: string; apellidos: string; telefono: string | null };
    curso: { nombre: string; grupo_whatsapp_url: string | null };
    convocatoria: {
      identificador: string;
      codigo: string;
      nombre: string;
      modalidad: string;
      fecha_inicio: string;
      fecha_fin: string;
      horarios: Array<{ dia: string; hora_inicio: string; hora_fin: string }>;
    };
    obligacion: {
      id: number;
      estado: string;
      monto_total: string;
      monto_pagado: string;
      saldo_pendiente: string;
      transacciones: Array<{
        id: number;
        tipo: string;
        monto: string;
        referencia: string | null;
        fecha_pago: string;
        estado: string;
        motivo_rechazo: string | null;
        metodo: { nombre: string };
        comprobantes: Array<{ id: number; nombre_original: string }>;
      }>;
    } | null;
    certificados: Array<{ id: string; codigo: string; estado: string; fecha_emision: string }>;
  };
  metodos: Array<{ id: number; nombre: string; requiere_referencia?: boolean; requiere_comprobante?: boolean }>;
}>();

const sesion = useSesionStore();
const tab = ref('pagos');
const pagoSheet = ref(false);
const anularMatOpen = ref(false);
const txReversarId = ref<number | null>(null);
const txRechazarId = ref<number | null>(null);
const certAnularId = ref<string | null>(null);

const pagoForm = useForm({
  metodo_pago_id: String(props.metodos[0]?.id ?? 1),
  monto: props.matricula.obligacion?.saldo_pendiente ?? '0.00',
  referencia: '',
  fecha_pago: new Date().toISOString().slice(0, 10),
  observacion: '',
  confirmar_ahora: true,
  comprobante: null as File | null,
});

const metodoSeleccionado = computed(() =>
  props.metodos.find((m) => String(m.id) === String(pagoForm.metodo_pago_id))
);

const registrarPago = () => {
  if (!props.matricula.obligacion) return;
  pagoForm.post(`/admin/obligaciones/${props.matricula.obligacion.id}/pagos`, {
    forceFormData: true,
    onSuccess: () => {
      pagoSheet.value = false;
      pagoForm.reset('referencia', 'observacion', 'comprobante');
    },
  });
};

const emitirCertificado = () => router.post(`/admin/matriculas/${props.matricula.id}/certificado`);
const confirmarTx = (id: number) => router.post(`/admin/transacciones/${id}/confirmar`);
const ejecutarRechazo = (motivo: string) => {
  if (txRechazarId.value === null) return;
  router.post(`/admin/transacciones/${txRechazarId.value}/rechazar`, { motivo }, {
    onFinish: () => { txRechazarId.value = null; },
  });
};
const ejecutarReverso = (motivo: string) => {
  if (txReversarId.value === null) return;
  router.post(`/admin/transacciones/${txReversarId.value}/reversar`, { motivo }, {
    onFinish: () => { txReversarId.value = null; },
  });
};
const ejecutarAnulacionMat = (motivo: string) => {
  router.post(`/admin/matriculas/${props.matricula.id}/anular`, { motivo }, {
    onFinish: () => { anularMatOpen.value = false; },
  });
};
const ejecutarAnulacionCert = (motivo: string) => {
  if (!certAnularId.value) return;
  router.post(`/admin/certificados/${certAnularId.value}/anular`, { motivo }, {
    onFinish: () => { certAnularId.value = null; },
  });
};
</script>

<template>
  <Head :title="`Matrícula ${matricula.codigo}`" />
  <PanelLayout>
    <CabeceraPagina
      :titulo="`Matrícula ${matricula.codigo}`"
      :descripcion="`${matricula.estudiante.apellidos}, ${matricula.estudiante.nombres} · ${matricula.curso.nombre}`"
      :breadcrumbs="[
        { label: 'Tablero', href: '/admin' },
        { label: 'Matrículas', href: '/admin/matriculas' },
        { label: matricula.codigo },
      ]"
    >
      <a
        :href="`/admin/matriculas/${matricula.id}/constancia`"
        target="_blank"
        class="inline-flex h-9 items-center gap-2 rounded-[8px] border border-border-strong bg-card px-3.5 text-sm font-medium shadow-card hover:bg-accent"
      >
        <FileText class="h-4 w-4 text-muted-foreground" /> Constancia PDF
      </a>
      <Button
        v-if="sesion.puede('certificados.emitir') && matricula.estado !== 'anulada'"
        @click="emitirCertificado"
      >
        <Award class="h-4 w-4" /> Emitir certificado
      </Button>
    </CabeceraPagina>

    <WorkspaceDetail>
      <Tabs v-model="tab">
        <TabsList>
          <TabsTrigger value="pagos">Libro de pagos</TabsTrigger>
          <TabsTrigger value="certificados">Certificados ({{ matricula.certificados.length }})</TabsTrigger>
          <TabsTrigger value="horarios">Edición y horarios</TabsTrigger>
        </TabsList>

        <TabsContent value="pagos">
          <SectionCard
            title="Movimientos financieros"
            description="Libro inmutable: los pagos confirmados nunca se editan ni borran; se corrigen con reverso compensatorio."
            body-class="p-0"
          >
            <template #actions>
              <Button
                v-if="matricula.obligacion && matricula.estado !== 'anulada' && sesion.puede('pagos.registrar') && Number(matricula.obligacion.saldo_pendiente) > 0"
                size="sm"
                @click="pagoSheet = true"
              >
                <Plus class="h-4 w-4" /> Registrar pago
              </Button>
            </template>

            <div v-if="matricula.obligacion && matricula.obligacion.transacciones.length > 0" class="divide-y divide-border/80">
              <div
                v-for="tx in matricula.obligacion.transacciones"
                :key="tx.id"
                class="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
              >
                <div class="space-y-1 min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-semibold text-foreground">
                      {{ tx.tipo === 'reverso' ? 'Reverso compensatorio' : tx.metodo.nombre }}
                    </span>
                    <span :class="['font-mono font-semibold tabular', tx.tipo === 'reverso' ? 'text-danger-fg' : 'text-foreground']">
                      {{ tx.tipo === 'reverso' ? '−' : '' }}{{ formatoMoneda(tx.monto) }}
                    </span>
                    <EstadoBadge dominio="pago" :valor="tx.estado" />
                  </div>
                  <p class="text-xs text-muted-foreground">
                    {{ formatoFecha(tx.fecha_pago) }} · Ref: <span class="font-mono">{{ tx.referencia || '—' }}</span>
                  </p>
                  <p v-if="tx.motivo_rechazo" class="text-xs text-danger-fg">Motivo rechazo: {{ tx.motivo_rechazo }}</p>
                  <div v-if="tx.comprobantes.length > 0" class="flex flex-wrap gap-1.5 pt-1">
                    <a
                      v-for="comp in tx.comprobantes"
                      :key="comp.id"
                      :href="`/admin/comprobantes/${comp.id}`"
                      target="_blank"
                      class="inline-flex items-center gap-1 rounded-[6px] border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary-soft"
                    >
                      <Paperclip class="h-3 w-3" /> {{ comp.nombre_original }}
                    </a>
                  </div>
                </div>

                <div class="flex items-center gap-1.5 shrink-0">
                  <Button
                    v-if="tx.estado === 'pendiente' && sesion.puede('pagos.confirmar')"
                    size="sm"
                    variant="outline"
                    @click="confirmarTx(tx.id)"
                  >
                    <CheckCircle2 class="h-3.5 w-3.5 text-success-fg" /> Confirmar
                  </Button>
                  <Button
                    v-if="tx.estado === 'pendiente' && sesion.puede('pagos.confirmar')"
                    size="sm"
                    variant="ghost"
                    class="text-danger-fg"
                    @click="txRechazarId = tx.id"
                  >
                    <XCircle class="h-3.5 w-3.5" /> Rechazar
                  </Button>
                  <Button
                    v-if="tx.estado === 'confirmado' && tx.tipo === 'pago' && sesion.puede('pagos.reversar')"
                    size="sm"
                    variant="ghost"
                    class="text-danger-fg"
                    @click="txReversarId = tx.id"
                  >
                    <RotateCcw class="h-3.5 w-3.5" /> Reversar
                  </Button>
                </div>
              </div>
            </div>
            <EmptyState v-else title="Sin movimientos de pago" description="Registra un pago parcial libre o total para abonar a esta matrícula." />
          </SectionCard>
        </TabsContent>

        <TabsContent value="certificados">
          <SectionCard title="Certificados de esta matrícula" body-class="p-0">
            <div v-if="matricula.certificados.length > 0" class="divide-y divide-border/80">
              <div v-for="c in matricula.certificados" :key="c.id" class="px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <p class="font-mono text-xs font-semibold text-foreground">{{ c.codigo }}</p>
                  <p class="text-xs text-muted-foreground">Emitido {{ formatoFecha(c.fecha_emision) }}</p>
                </div>
                <div class="flex items-center gap-2">
                  <EstadoBadge dominio="certificado" :valor="c.estado" />
                  <a :href="`/admin/certificados/${c.id}/pdf`" target="_blank" class="text-xs font-medium text-primary hover:underline px-1.5">PDF</a>
                  <a :href="`/verificar/${c.codigo}`" target="_blank" class="text-xs text-muted-foreground hover:text-primary px-1.5">QR</a>
                  <Button
                    v-if="c.estado === 'emitido' && sesion.puede('certificados.anular')"
                    size="sm"
                    variant="ghost"
                    class="text-danger-fg"
                    @click="certAnularId = c.id"
                  >
                    Anular
                  </Button>
                </div>
              </div>
            </div>
            <EmptyState
              v-else
              title="Sin certificados emitidos"
              :description="Number(matricula.obligacion?.saldo_pendiente || 0) > 0 ? 'Salda la obligación pendiente para habilitar la emisión.' : 'La matrícula está lista para emitir su certificado con QR.'"
            />
          </SectionCard>
        </TabsContent>

        <TabsContent value="horarios">
          <SectionCard title="Datos de la convocatoria">
            <div class="space-y-3 text-sm">
              <div class="flex items-center justify-between">
                <Link :href="`/admin/convocatorias/${matricula.convocatoria.identificador}`" class="font-semibold text-primary hover:underline">
                  {{ matricula.convocatoria.codigo }} — {{ matricula.convocatoria.nombre }}
                </Link>
                <span class="capitalize text-xs text-muted-foreground">{{ matricula.convocatoria.modalidad }}</span>
              </div>
              <p class="text-xs text-muted-foreground tabular">
                Del {{ formatoFecha(matricula.convocatoria.fecha_inicio) }} al {{ formatoFecha(matricula.convocatoria.fecha_fin) }}
              </p>
              <div v-if="matricula.convocatoria.horarios.length > 0" class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                <div v-for="(h, i) in matricula.convocatoria.horarios" :key="i" class="rounded-[8px] border border-border bg-muted/40 px-3 py-2 text-xs flex justify-between">
                  <span class="capitalize font-medium">{{ h.dia }}</span>
                  <span class="font-mono tabular">{{ h.hora_inicio.slice(0, 5) }} – {{ h.hora_fin.slice(0, 5) }}</span>
                </div>
              </div>
              <p v-else class="text-xs text-muted-foreground">Sin horarios cargados en esta edición.</p>
            </div>
          </SectionCard>
        </TabsContent>
      </Tabs>

      <template #aside>
        <SectionCard title="Resumen financiero">
          <div class="space-y-4">
            <div class="flex items-center justify-between">
              <span class="text-xs text-muted-foreground">Estado</span>
              <EstadoBadge dominio="matricula" :valor="matricula.estado" />
            </div>
            <p v-if="matricula.motivo_anulacion" class="rounded-[8px] bg-danger-bg px-3 py-2 text-xs text-danger-fg">
              Anulada: {{ matricula.motivo_anulacion }}
            </p>
            <div v-if="matricula.obligacion" class="space-y-2">
              <Progress
                :value="Number(matricula.obligacion.monto_pagado)"
                :max="Math.max(1, Number(matricula.obligacion.monto_total))"
                :tone="Number(matricula.obligacion.saldo_pendiente) === 0 ? 'success' : 'primary'"
              />
              <div class="space-y-1.5 text-xs pt-1">
                <div class="flex justify-between"><span class="text-muted-foreground">Total</span><strong class="tabular">{{ formatoMoneda(matricula.obligacion.monto_total) }}</strong></div>
                <div class="flex justify-between"><span class="text-muted-foreground">Pagado</span><strong class="tabular text-success-fg">{{ formatoMoneda(matricula.obligacion.monto_pagado) }}</strong></div>
                <div class="flex justify-between"><span class="text-muted-foreground">Saldo pendiente</span><strong class="tabular">{{ formatoMoneda(matricula.obligacion.saldo_pendiente) }}</strong></div>
              </div>
              <a
                v-if="sesion.puede('pagos.ver')"
                :href="`/admin/obligaciones/${matricula.obligacion.id}/recibo`"
                target="_blank"
                class="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline pt-1"
              >
                <FileText class="h-3.5 w-3.5" /> Descargar recibo PDF
              </a>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Contacto y acciones">
          <div class="space-y-2">
            <Link :href="`/admin/estudiantes/${matricula.estudiante.id}`" class="flex items-center justify-between rounded-[8px] border border-border px-3 py-2 text-xs font-medium hover:bg-accent">
              <span>Ver ficha del estudiante</span>
              <ExternalLink class="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
            <a
              v-if="matricula.estudiante.telefono"
              :href="enlaceWhatsapp(matricula.estudiante.telefono, `Hola ${matricula.estudiante.nombres}, te confirmamos tu matrícula ${matricula.codigo} en ${matricula.curso.nombre}.`)"
              target="_blank"
              rel="noopener"
              class="flex items-center justify-between rounded-[8px] border border-border px-3 py-2 text-xs font-medium hover:bg-accent"
            >
              <span class="flex items-center gap-1.5"><MessageCircle class="h-3.5 w-3.5 text-success-fg" /> WhatsApp estudiante</span>
              <ExternalLink class="h-3.5 w-3.5 text-muted-foreground" />
            </a>
            <a
              v-if="matricula.curso.grupo_whatsapp_url"
              :href="matricula.curso.grupo_whatsapp_url"
              target="_blank"
              rel="noopener"
              class="flex items-center justify-between rounded-[8px] border border-border px-3 py-2 text-xs font-medium hover:bg-accent"
            >
              <span class="flex items-center gap-1.5"><Users class="h-3.5 w-3.5 text-primary" /> Grupo WhatsApp curso</span>
              <ExternalLink class="h-3.5 w-3.5 text-muted-foreground" />
            </a>
          </div>
        </SectionCard>

        <SectionCard v-if="matricula.estado !== 'anulada' && sesion.puede('matriculas.anular')" class="border-danger-solid/25">
          <p class="text-xs text-muted-foreground mb-3">Anular libera el cupo en la convocatoria y anula cualquier certificado emitido.</p>
          <Button variant="outline" size="sm" class="w-full text-danger-fg hover:bg-danger-bg" @click="anularMatOpen = true">
            <Ban class="h-4 w-4" /> Anular matrícula
          </Button>
        </SectionCard>
      </template>
    </WorkspaceDetail>

    <!-- Sheet registrar pago -->
    <Sheet v-model:open="pagoSheet" title="Registrar pago" description="Pago parcial libre o cancelación total sin sobrepago.">
      <form id="form-pago" class="space-y-4" @submit.prevent="registrarPago">
        <FormField label="Método de pago" required :error="pagoForm.errors.metodo_pago_id">
          <Select
            v-model="pagoForm.metodo_pago_id"
            :options="metodos.map((m) => ({ value: String(m.id), label: m.nombre }))"
          />
        </FormField>

        <div class="grid grid-cols-2 gap-3">
          <FormField label="Monto (S/)" required :error="pagoForm.errors.monto">
            <Input v-model="pagoForm.monto" type="number" step="0.01" min="0.01" required />
          </FormField>
          <FormField label="Fecha de pago" required :error="pagoForm.errors.fecha_pago">
            <Input v-model="pagoForm.fecha_pago" type="date" required />
          </FormField>
        </div>

        <FormField
          label="Referencia / N.° operación"
          :required="Boolean(metodoSeleccionado?.requiere_referencia)"
          :error="pagoForm.errors.referencia"
        >
          <Input v-model="pagoForm.referencia" />
        </FormField>

        <FormField
          label="Comprobante privado (JPG/PNG/WebP/PDF, máx. 4 MB)"
          :required="Boolean(metodoSeleccionado?.requiere_comprobante)"
          :error="pagoForm.errors.comprobante"
        >
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            class="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-[7px] file:border file:border-border-strong file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-medium hover:file:bg-accent"
            @change="pagoForm.comprobante = (($event.target as HTMLInputElement).files?.[0] ?? null)"
          />
        </FormField>

        <FormField label="Observación (opcional)" :error="pagoForm.errors.observacion">
          <Textarea v-model="pagoForm.observacion" :rows="2" />
        </FormField>

        <div v-if="sesion.puede('pagos.confirmar')" class="flex items-center justify-between rounded-[10px] border border-border bg-muted/40 p-3">
          <div>
            <p class="text-sm font-medium">Confirmar inmediatamente</p>
            <p class="text-xs text-muted-foreground">Descuenta del saldo al guardar.</p>
          </div>
          <Switch v-model="pagoForm.confirmar_ahora" aria-label="Confirmar inmediatamente" />
        </div>
      </form>
      <template #footer>
        <Button variant="outline" @click="pagoSheet = false">Cancelar</Button>
        <Button type="submit" form="form-pago" :disabled="pagoForm.processing">Guardar pago</Button>
      </template>
    </Sheet>

    <!-- ConfirmDialogs Reka UI -->
    <ConfirmDialog
      :open="txRechazarId !== null"
      title="Rechazar pago pendiente"
      description="Indica el motivo por el cual se rechaza este registro de pago."
      confirm-label="Rechazar pago"
      destructive
      require-reason
      :reason-min-length="3"
      @update:open="(v) => { if (!v) txRechazarId = null; }"
      @confirm="ejecutarRechazo"
    />

    <ConfirmDialog
      :open="txReversarId !== null"
      title="Reversar pago confirmado"
      description="Se creará un asiento compensatorio negativo sin borrar el pago original y se restaurará el saldo pendiente."
      confirm-label="Registrar reverso"
      destructive
      require-reason
      @update:open="(v) => { if (!v) txReversarId = null; }"
      @confirm="ejecutarReverso"
    />

    <ConfirmDialog
      v-model:open="anularMatOpen"
      title="Anular matrícula"
      description="Se liberará el cupo en la convocatoria, se anulará la obligación y cualquier certificado vigente."
      confirm-label="Anular matrícula"
      destructive
      require-reason
      @confirm="ejecutarAnulacionMat"
    />

    <ConfirmDialog
      :open="certAnularId !== null"
      title="Anular certificado"
      description="El código QR seguirá respondiendo públicamente indicando que el certificado fue anulado."
      confirm-label="Anular certificado"
      destructive
      require-reason
      @update:open="(v) => { if (!v) certAnularId = null; }"
      @confirm="ejecutarAnulacionCert"
    />
  </PanelLayout>
</template>
