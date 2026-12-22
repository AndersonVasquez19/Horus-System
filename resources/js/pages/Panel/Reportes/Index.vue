<script setup lang="ts">
import { ref } from 'vue';
import { Head, Link, router } from '@inertiajs/vue3';
import { Download, FileSpreadsheet, FileText, ClipboardList, CheckCircle2, Clock, Wallet } from 'lucide-vue-next';
import PanelLayout from '@/layouts/PanelLayout.vue';
import CabeceraPagina from '@/components/panel/CabeceraPagina.vue';
import StatCard from '@/components/panel/StatCard.vue';
import SectionCard from '@/components/panel/SectionCard.vue';
import Button from '@/components/ui/Button.vue';
import Input from '@/components/ui/Input.vue';
import DropdownMenu from '@/components/ui/DropdownMenu.vue';
import Tabs from '@/components/ui/Tabs.vue';
import TabsList from '@/components/ui/TabsList.vue';
import TabsTrigger from '@/components/ui/TabsTrigger.vue';
import TabsContent from '@/components/ui/TabsContent.vue';
import EstadoBadge from '@/components/ui/EstadoBadge.vue';
import { formatoFecha, formatoMoneda } from '@/lib/formato';
import { useSesionStore } from '@/stores/sesion';

const props = defineProps<{
  filtros: { desde: string; hasta: string };
  resumen: {
    total_matriculas: number;
    matriculas_pagadas: number;
    matriculas_pendientes: number;
    total_recaudado: number;
  };
  matriculas: Array<{
    id: number;
    codigo: string;
    fecha_matricula: string;
    monto_total: string;
    monto_pagado: string;
    estado: string;
    estudiante: { dni: string; nombres: string; apellidos: string };
    curso: { nombre: string };
    convocatoria: { codigo: string };
  }>;
  pagos: Array<{
    id: number;
    fecha_pago: string;
    monto: string;
    referencia: string | null;
    metodo: { nombre: string };
    obligacion: { matricula: { id: number; codigo: string; estudiante: { nombres: string; apellidos: string } } };
  }>;
}>();

const sesion = useSesionStore();
const desde = ref(props.filtros.desde);
const hasta = ref(props.filtros.hasta);
const tab = ref('matriculas');

const filtrar = () => router.get('/admin/reportes', { desde: desde.value, hasta: hasta.value }, { preserveState: true, replace: true });
</script>

<template>
  <Head title="Reportes" />
  <PanelLayout>
    <CabeceraPagina
      titulo="Reportes"
      descripcion="Resumen operativo de matrículas y pagos confirmados por rango de fechas."
      :breadcrumbs="[{ label: 'Tablero', href: '/admin' }, { label: 'Reportes' }]"
    >
      <DropdownMenu
        v-if="sesion.puede('reportes.exportar.excel') || sesion.puede('reportes.exportar.pdf')"
        :items="[
          ...(sesion.puede('reportes.exportar.excel')
            ? [{ label: 'Exportar Excel (.xlsx)', icon: FileSpreadsheet, href: `/admin/reportes/excel?desde=${desde}&hasta=${hasta}` }]
            : []),
          ...(sesion.puede('reportes.exportar.pdf')
            ? [{ label: 'Exportar PDF', icon: FileText, href: `/admin/reportes/pdf?desde=${desde}&hasta=${hasta}` }]
            : []),
        ]"
      >
        <Button variant="outline"><Download class="h-4 w-4" /> Exportar</Button>
      </DropdownMenu>
    </CabeceraPagina>

    <SectionCard class="mb-6" body-class="py-3.5 px-5">
      <form class="flex flex-wrap items-end gap-3" @submit.prevent="filtrar">
        <div class="space-y-1">
          <label class="text-xs font-medium text-muted-foreground">Desde</label>
          <Input v-model="desde" type="date" class="w-44" />
        </div>
        <div class="space-y-1">
          <label class="text-xs font-medium text-muted-foreground">Hasta</label>
          <Input v-model="hasta" type="date" class="w-44" />
        </div>
        <Button type="submit">Aplicar rango</Button>
      </form>
    </SectionCard>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      <StatCard label="Total matrículas" :value="resumen.total_matriculas" :icon="ClipboardList" tone="primary" />
      <StatCard label="Pagadas" :value="resumen.matriculas_pagadas" :icon="CheckCircle2" tone="success" />
      <StatCard label="Pendientes" :value="resumen.matriculas_pendientes" :icon="Clock" tone="warning" />
      <StatCard label="Recaudado confirmado" :value="formatoMoneda(resumen.total_recaudado)" :icon="Wallet" tone="success" />
    </div>

    <SectionCard body-class="p-0">
      <Tabs v-model="tab">
        <div class="border-b border-border px-5 pt-4 pb-3">
          <TabsList>
            <TabsTrigger value="matriculas">Matrículas ({{ matriculas.length }})</TabsTrigger>
            <TabsTrigger value="pagos">Pagos confirmados ({{ pagos.length }})</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="matriculas" class="mt-0">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="border-b border-border bg-muted/60 text-left text-xs font-medium text-muted-foreground">
                <tr>
                  <th class="px-5 py-3">Código</th>
                  <th class="px-5 py-3">Estudiante</th>
                  <th class="px-5 py-3">Curso</th>
                  <th class="px-5 py-3">Fecha</th>
                  <th class="px-5 py-3">Pago</th>
                  <th class="px-5 py-3">Estado</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border/80">
                <tr v-for="m in matriculas" :key="m.id" class="h-12 hover:bg-accent/40">
                  <td class="px-5 py-2.5 font-mono text-xs">
                    <Link :href="`/admin/matriculas/${m.id}`" class="text-primary hover:underline">{{ m.codigo }}</Link>
                  </td>
                  <td class="px-5 py-2.5">{{ m.estudiante.apellidos }}, {{ m.estudiante.nombres }}</td>
                  <td class="px-5 py-2.5 text-xs text-muted-foreground">{{ m.curso.nombre }}</td>
                  <td class="px-5 py-2.5 text-xs tabular">{{ formatoFecha(m.fecha_matricula) }}</td>
                  <td class="px-5 py-2.5 text-xs tabular">{{ formatoMoneda(m.monto_pagado) }} / {{ formatoMoneda(m.monto_total) }}</td>
                  <td class="px-5 py-2.5"><EstadoBadge dominio="matricula" :valor="m.estado" /></td>
                </tr>
                <tr v-if="matriculas.length === 0">
                  <td colspan="6" class="px-5 py-10 text-center text-xs text-muted-foreground">Sin matrículas en el rango seleccionado.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="pagos" class="mt-0">
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="border-b border-border bg-muted/60 text-left text-xs font-medium text-muted-foreground">
                <tr>
                  <th class="px-5 py-3">Fecha</th>
                  <th class="px-5 py-3">Estudiante</th>
                  <th class="px-5 py-3">Matrícula</th>
                  <th class="px-5 py-3">Método</th>
                  <th class="px-5 py-3">Referencia</th>
                  <th class="px-5 py-3 text-right">Monto</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-border/80">
                <tr v-for="p in pagos" :key="p.id" class="h-12 hover:bg-accent/40">
                  <td class="px-5 py-2.5 text-xs tabular">{{ formatoFecha(p.fecha_pago) }}</td>
                  <td class="px-5 py-2.5">{{ p.obligacion.matricula.estudiante.apellidos }}, {{ p.obligacion.matricula.estudiante.nombres }}</td>
                  <td class="px-5 py-2.5 font-mono text-xs">
                    <Link :href="`/admin/matriculas/${p.obligacion.matricula.id}`" class="text-primary hover:underline">{{ p.obligacion.matricula.codigo }}</Link>
                  </td>
                  <td class="px-5 py-2.5 text-xs">{{ p.metodo.nombre }}</td>
                  <td class="px-5 py-2.5 font-mono text-xs text-muted-foreground">{{ p.referencia || '—' }}</td>
                  <td class="px-5 py-2.5 text-right font-semibold tabular">{{ formatoMoneda(p.monto) }}</td>
                </tr>
                <tr v-if="pagos.length === 0">
                  <td colspan="6" class="px-5 py-10 text-center text-xs text-muted-foreground">Sin pagos confirmados en el rango seleccionado.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>
    </SectionCard>
  </PanelLayout>
</template>
