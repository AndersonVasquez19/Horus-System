<script setup lang="ts">
import { ref } from 'vue';
import { Head, Link } from '@inertiajs/vue3';
import {
  Users, BookOpen, ClipboardList, Wallet, AlertTriangle, BookMarked, Mail,
  ArrowRight, BarChart3, Award, Clock,
} from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import StatCard from '@/components/panel/StatCard.vue';
import SectionCard from '@/components/panel/SectionCard.vue';
import EmptyState from '@/components/panel/EmptyState.vue';
import RejillaCupos from '@/components/panel/RejillaCupos.vue';
import Progress from '@/components/ui/Progress.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import Tabs from '@/components/ui/Tabs.vue';
import TabsList from '@/components/ui/TabsList.vue';
import TabsTrigger from '@/components/ui/TabsTrigger.vue';
import TabsContent from '@/components/ui/TabsContent.vue';
import { formatoMoneda, formatoFecha } from '@/lib/formato';
import { useSesionStore } from '@/stores/sesion';

defineProps<{
  kpis: {
    estudiantes_activos: number;
    cursos_activos: number;
    matriculas_vigentes: number;
    pagos_pendientes_confirmar: number;
    recaudado_mes: number;
    saldo_por_cobrar: number;
    certificados_emitidos: number;
    reclamaciones_pendientes: number;
    mensajes_nuevos: number;
  };
  convocatorias: Array<{
    id: number;
    identificador: string;
    codigo: string;
    nombre: string;
    curso: string;
    modalidad: string;
    estado: string;
    fecha_inicio: string;
    cupos_maximos: number;
    cupos_ocupados: number;
  }>;
  pagos_pendientes: Array<{
    id: number;
    monto: string;
    metodo: string;
    fecha_pago: string;
    matricula_id: number;
    estudiante: string;
  }>;
  alertas: {
    reclamaciones_por_vencer: number;
    cobros_vencidos: number;
  };
}>();

const sesion = useSesionStore();
const colaTab = ref('pagos');

const ocupacionTone = (ocupados: number, maximos: number) => {
  if (maximos <= 0) return 'primary';
  const ratio = ocupados / maximos;
  if (ratio >= 1) return 'danger';
  if (ratio >= 0.8) return 'warning';
  return 'success';
};
</script>

<template>
  <Head title="Tablero" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Tablero académico"
      :descripcion="`Hola, ${sesion.user?.name || 'equipo'}. Vista consolidada de cupos, matrículas, pagos y atención.`"
    >
      <Link
        v-if="sesion.puede('estudiantes.crear')"
        href="/admin/estudiantes"
        class="inline-flex h-9 items-center gap-2 rounded-[8px] border border-border-strong bg-card px-3.5 text-sm font-medium text-foreground shadow-card hover:bg-accent"
      >
        <Users class="h-4 w-4 text-muted-foreground" /> Estudiantes
      </Link>
      <Link
        v-if="sesion.puede('reportes.ver')"
        href="/admin/reportes"
        class="inline-flex h-9 items-center gap-2 rounded-[8px] border border-border-strong bg-card px-3.5 text-sm font-medium text-foreground shadow-card hover:bg-accent"
      >
        <BarChart3 class="h-4 w-4 text-muted-foreground" /> Reportes
      </Link>
      <Link
        v-if="sesion.puede('matriculas.crear')"
        href="/admin/matriculas"
        class="inline-flex h-9 items-center gap-2 rounded-[8px] bg-primary px-4 text-sm font-medium text-primary-foreground shadow-card hover:bg-primary-hover"
      >
        <ClipboardList class="h-4 w-4" /> Matrículas
      </Link>
    </CabeceraPagina>

    <!-- Alertas accionables -->
    <div
      v-if="alertas.cobros_vencidos > 0 || alertas.reclamaciones_por_vencer > 0 || kpis.pagos_pendientes_confirmar > 0"
      class="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6"
    >
      <Link
        v-if="kpis.pagos_pendientes_confirmar > 0"
        href="/admin/matriculas?estado=pendiente"
        class="flex items-center justify-between gap-3 rounded-[10px] border border-warning-solid/30 bg-warning-bg px-4 py-3 text-warning-fg hover:brightness-95 transition"
      >
        <span class="flex items-center gap-2.5 text-sm font-medium">
          <Clock class="h-4 w-4 shrink-0" />
          <span><strong class="tabular">{{ kpis.pagos_pendientes_confirmar }}</strong> pago(s) por confirmar</span>
        </span>
        <ArrowRight class="h-4 w-4 shrink-0 opacity-70" />
      </Link>

      <Link
        v-if="alertas.cobros_vencidos > 0"
        href="/admin/matriculas?estado=pendiente"
        class="flex items-center justify-between gap-3 rounded-[10px] border border-danger-solid/30 bg-danger-bg px-4 py-3 text-danger-fg hover:brightness-95 transition"
      >
        <span class="flex items-center gap-2.5 text-sm font-medium">
          <AlertTriangle class="h-4 w-4 shrink-0" />
          <span><strong class="tabular">{{ alertas.cobros_vencidos }}</strong> cobro(s) vencido(s)</span>
        </span>
        <ArrowRight class="h-4 w-4 shrink-0 opacity-70" />
      </Link>

      <Link
        v-if="alertas.reclamaciones_por_vencer > 0"
        href="/admin/reclamaciones"
        class="flex items-center justify-between gap-3 rounded-[10px] border border-warning-solid/30 bg-warning-bg px-4 py-3 text-warning-fg hover:brightness-95 transition"
      >
        <span class="flex items-center gap-2.5 text-sm font-medium">
          <BookMarked class="h-4 w-4 shrink-0" />
          <span><strong class="tabular">{{ alertas.reclamaciones_por_vencer }}</strong> reclamación(es) por vencer</span>
        </span>
        <ArrowRight class="h-4 w-4 shrink-0 opacity-70" />
      </Link>
    </div>

    <!-- KPIs principales -->
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
      <StatCard
        label="Estudiantes activos"
        :value="kpis.estudiantes_activos"
        hint="Identificados con DNI"
        :icon="Users"
        tone="primary"
        href="/admin/estudiantes"
      />
      <StatCard
        label="Cursos activos"
        :value="kpis.cursos_activos"
        :hint="`${kpis.certificados_emitidos} certificados emitidos`"
        :icon="BookOpen"
        href="/admin/cursos"
      />
      <StatCard
        label="Matrículas vigentes"
        :value="kpis.matriculas_vigentes"
        hint="Pendientes y pagadas"
        :icon="ClipboardList"
        tone="success"
        href="/admin/matriculas"
      />
      <StatCard
        label="Recaudado este mes"
        :value="formatoMoneda(kpis.recaudado_mes)"
        :hint="`Saldo pendiente: ${formatoMoneda(kpis.saldo_por_cobrar)}`"
        :icon="Wallet"
        tone="warning"
        href="/admin/reportes"
      />
    </div>

    <!-- Workspace 8/4 -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <SectionCard
        class="lg:col-span-8"
        title="Tablero de cupos activos"
        description="Ediciones abiertas y en curso ordenadas por fecha de inicio."
        body-class="p-0"
      >
        <template #actions>
          <Link href="/admin/convocatorias" class="text-xs font-medium text-primary hover:underline">
            Ver todas →
          </Link>
        </template>

        <div v-if="convocatorias.length > 0" class="divide-y divide-border/80">
          <Link
            v-for="c in convocatorias"
            :key="c.id"
            :href="`/admin/convocatorias/${c.identificador}`"
            class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-accent/45 transition-colors"
          >
            <div class="min-w-0 flex-1 space-y-2">
              <div class="flex flex-wrap items-center gap-2">
                <p class="text-sm font-semibold text-foreground truncate">{{ c.nombre }}</p>
                <EstadoBadge dominio="convocatoria" :valor="c.estado" />
              </div>
              <p class="text-xs text-muted-foreground">
                <span class="font-mono">{{ c.codigo }}</span> · {{ c.curso }} · <span class="capitalize">{{ c.modalidad }}</span> · Inicio {{ formatoFecha(c.fecha_inicio) }}
              </p>
              <div class="max-w-xs flex items-center gap-2.5">
                <Progress :value="c.cupos_ocupados" :max="c.cupos_maximos" :tone="ocupacionTone(c.cupos_ocupados, c.cupos_maximos)" class="h-1.5" />
                <span class="text-[11px] font-mono text-subtle-foreground tabular whitespace-nowrap">
                  {{ c.cupos_ocupados }}/{{ c.cupos_maximos }}
                </span>
              </div>
            </div>

            <RejillaCupos :ocupados="c.cupos_ocupados" :maximos="c.cupos_maximos" />
          </Link>
        </div>

        <EmptyState
          v-else
          title="Sin convocatorias activas"
          description="Abre una nueva convocatoria para empezar a registrar matrículas y controlar cupos."
        >
          <Link v-if="sesion.puede('convocatorias.crear')" href="/admin/convocatorias" class="text-xs font-medium text-primary hover:underline">
            Ir a convocatorias →
          </Link>
        </EmptyState>
      </SectionCard>

      <SectionCard class="lg:col-span-4" title="Cola de atención" description="Pendientes operativos del día.">
        <Tabs v-model="colaTab">
          <TabsList class="w-full grid grid-cols-2">
            <TabsTrigger value="pagos">Pagos ({{ kpis.pagos_pendientes_confirmar }})</TabsTrigger>
            <TabsTrigger value="atencion">Atención ({{ kpis.reclamaciones_pendientes + kpis.mensajes_nuevos }})</TabsTrigger>
          </TabsList>

          <TabsContent value="pagos">
            <div v-if="pagos_pendientes.length > 0" class="divide-y divide-border/70">
              <Link
                v-for="p in pagos_pendientes"
                :key="p.id"
                :href="`/admin/matriculas/${p.matricula_id}`"
                class="block py-2.5 hover:bg-accent/50 rounded-[7px] px-2 -mx-2 transition-colors"
              >
                <div class="flex items-center justify-between gap-2 text-sm">
                  <span class="font-medium text-foreground truncate">{{ p.estudiante }}</span>
                  <span class="font-semibold tabular text-primary shrink-0">{{ formatoMoneda(p.monto) }}</span>
                </div>
                <p class="text-[11px] text-muted-foreground mt-0.5">{{ p.metodo }} · {{ formatoFecha(p.fecha_pago) }}</p>
              </Link>
            </div>
            <p v-else class="py-6 text-center text-xs text-muted-foreground">No hay pagos pendientes de confirmación.</p>
          </TabsContent>

          <TabsContent value="atencion" class="space-y-2.5">
            <Link href="/admin/reclamaciones" class="flex items-center justify-between rounded-[9px] border border-border p-3 hover:bg-accent transition-colors">
              <span class="flex items-center gap-2 text-sm"><BookMarked class="h-4 w-4 text-muted-foreground" /> Reclamaciones</span>
              <span class="rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-semibold text-warning-fg tabular">{{ kpis.reclamaciones_pendientes }}</span>
            </Link>
            <Link href="/admin/mensajes" class="flex items-center justify-between rounded-[9px] border border-border p-3 hover:bg-accent transition-colors">
              <span class="flex items-center gap-2 text-sm"><Mail class="h-4 w-4 text-muted-foreground" /> Mensajes nuevos</span>
              <span class="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary tabular">{{ kpis.mensajes_nuevos }}</span>
            </Link>
            <Link href="/admin/certificados" class="flex items-center justify-between rounded-[9px] border border-border p-3 hover:bg-accent transition-colors">
              <span class="flex items-center gap-2 text-sm"><Award class="h-4 w-4 text-muted-foreground" /> Certificados</span>
              <span class="text-sm font-semibold text-foreground tabular">{{ kpis.certificados_emitidos }}</span>
            </Link>
          </TabsContent>
        </Tabs>
      </SectionCard>
    </div>
  </PanelLayout>
</template>
