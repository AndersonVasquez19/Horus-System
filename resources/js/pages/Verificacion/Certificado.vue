<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { ShieldCheck, ShieldAlert } from 'lucide-vue-next';
import SitioLayout from '@/layouts/SitioLayout.vue';
import { formatoFecha } from '@/lib/formato';

defineProps<{
  codigo: string;
  certificado: {
    codigo: string;
    estudiante_nombre: string;
    curso_nombre: string;
    duracion_horas: number;
    fecha_emision: string;
    estado: 'emitido' | 'anulado';
  } | null;
}>();
</script>

<template>
  <Head :title="`Verificar certificado ${codigo}`" />
  <SitioLayout>
    <section class="superficie-clara bg-[#EEF1F5] py-20">
      <div class="mx-auto max-w-xl px-4">
        <div v-if="certificado && certificado.estado === 'emitido'" class="rounded-[10px] border border-[#D5DCE5] bg-white p-8 shadow-[var(--shadow-reposo)] space-y-5 text-center">
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <ShieldCheck class="h-8 w-8" />
          </div>
          <h1 class="font-heading text-2xl font-extrabold text-[#0A2540]">Certificado auténtico y vigente</h1>
          <dl class="divide-y divide-[#D5DCE5] border-y border-[#D5DCE5] text-sm text-left">
            <div class="flex justify-between py-2.5"><dt class="text-[#44546A]">Código</dt><dd class="font-mono font-semibold">{{ certificado.codigo }}</dd></div>
            <div class="flex justify-between py-2.5"><dt class="text-[#44546A]">Otorgado a</dt><dd class="font-semibold">{{ certificado.estudiante_nombre }}</dd></div>
            <div class="flex justify-between py-2.5"><dt class="text-[#44546A]">Curso</dt><dd class="font-semibold text-right">{{ certificado.curso_nombre }}</dd></div>
            <div class="flex justify-between py-2.5"><dt class="text-[#44546A]">Duración</dt><dd>{{ certificado.duracion_horas }} horas</dd></div>
            <div class="flex justify-between py-2.5"><dt class="text-[#44546A]">Emisión</dt><dd>{{ formatoFecha(certificado.fecha_emision) }}</dd></div>
          </dl>
          <Link href="/" class="inline-flex text-sm font-semibold text-[#0A2540] underline decoration-[#C9A961] underline-offset-4">Volver al inicio</Link>
        </div>

        <div v-else class="rounded-[10px] border border-[#D5DCE5] bg-white p-8 shadow-[var(--shadow-reposo)] space-y-4 text-center">
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-700">
            <ShieldAlert class="h-8 w-8" />
          </div>
          <h1 class="font-heading text-xl font-extrabold text-[#0A2540]">
            {{ certificado?.estado === 'anulado' ? 'Certificado anulado' : 'Certificado no encontrado' }}
          </h1>
          <p class="text-sm text-[#44546A]">Código consultado: <span class="font-mono font-semibold">{{ codigo }}</span></p>
        </div>
      </div>
    </section>
  </SitioLayout>
</template>
