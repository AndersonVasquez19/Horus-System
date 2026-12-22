<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';
import { formatoFecha } from '@/lib/formato';

defineProps<{
  edicion: {
    codigo: string;
    nombre: string;
    curso: string;
    modalidad: string;
    estado: string;
    fecha_inicio: string;
    fecha_fin: string;
    duracion_horas: number;
    horarios: Array<{ dia: string; hora_inicio: string; hora_fin: string }>;
  };
}>();
</script>

<template>
  <Head :title="edicion.nombre" />
  <SitioLayout>
    <section class="superficie-clara bg-white py-20 lg:py-24">
      <div class="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div class="space-y-3">
          <SelloTejido color="ink" :size="28" />
          <p class="text-xs font-bold uppercase tracking-widest text-[#856424]">{{ edicion.codigo }} · {{ edicion.modalidad }}</p>
          <h1 class="font-heading text-3xl sm:text-4xl font-extrabold text-[#0A2540]">{{ edicion.nombre }}</h1>
          <p class="text-[#44546A]">{{ edicion.curso }} · {{ edicion.duracion_horas }} horas académicas</p>
        </div>

        <div class="grid grid-cols-2 gap-4 rounded-[6px] border border-[#D5DCE5] bg-[#EEF1F5] p-6 text-sm">
          <div><span class="block text-xs text-[#44546A]">Inicio</span><strong>{{ formatoFecha(edicion.fecha_inicio) }}</strong></div>
          <div><span class="block text-xs text-[#44546A]">Fin</span><strong>{{ formatoFecha(edicion.fecha_fin) }}</strong></div>
        </div>

        <div class="space-y-3">
          <h2 class="font-heading text-lg font-bold text-[#0A2540]">Horario de clases</h2>
          <div v-if="edicion.horarios.length > 0" class="divide-y divide-[#D5DCE5] rounded-[6px] border border-[#D5DCE5]">
            <div v-for="(h, i) in edicion.horarios" :key="i" class="flex justify-between px-4 py-3 text-sm">
              <span class="capitalize font-medium">{{ h.dia }}</span>
              <span class="tabular text-[#44546A]">{{ h.hora_inicio }} – {{ h.hora_fin }}</span>
            </div>
          </div>
          <p v-else class="text-sm text-[#44546A]">Horarios por confirmar.</p>
        </div>
      </div>
    </section>
  </SitioLayout>
</template>
