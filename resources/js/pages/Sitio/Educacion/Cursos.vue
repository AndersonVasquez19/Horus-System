<script setup lang="ts">
import { computed, ref } from 'vue';
import { Head, Link } from '@inertiajs/vue3';
import { Calendar, Clock, Award, MessageCircle, ArrowRight } from 'lucide-vue-next';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';
import { enlaceWhatsapp } from '@/lib/formato';
import type { CursoPublico } from '@/types';

const props = defineProps<{ cursos: CursoPublico[] }>();
const modalidad = ref<'todas' | 'presencial' | 'virtual' | 'semipresencial'>('todas');

const filtrados = computed(() =>
  modalidad.value === 'todas'
    ? props.cursos
    : props.cursos.filter((c) => c.modalidad === modalidad.value)
);
</script>

<template>
  <Head>
    <title>Cursos vigentes — Horus Group SRL</title>
    <meta name="description" content="Explora los cursos presenciales, virtuales y semipresenciales vigentes de Horus Group SRL en Cajamarca." />
  </Head>
  <SitioLayout>
    <section class="superficie-clara bg-white py-20 lg:py-24">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <div class="space-y-4">
          <SelloTejido color="ink" :size="32" />
          <h1 class="font-heading text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[#0A2540]">Cursos vigentes</h1>
          <p class="max-w-2xl text-[#44546A]">Consulta nuestra oferta formativa vigente por modalidad y solicita tu inscripción directamente por WhatsApp.</p>
        </div>

        <div class="flex flex-wrap gap-2">
          <button
            v-for="m in (['todas', 'presencial', 'virtual', 'semipresencial'] as const)"
            :key="m"
            type="button"
            :class="[
              'rounded-[6px] border px-4 py-2 text-sm font-medium capitalize cursor-pointer transition-colors',
              modalidad === m ? 'border-[#0A2540] bg-[#0A2540] text-white' : 'border-[#D5DCE5] bg-white text-[#0A2540] hover:bg-[#EEF1F5]',
            ]"
            @click="modalidad = m"
          >
            {{ m }}
          </button>
        </div>

        <div v-if="filtrados.length > 0" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <article
            v-for="curso in filtrados"
            :key="curso.id"
            class="flex flex-col rounded-[6px] border border-[#D5DCE5] bg-white overflow-hidden shadow-[var(--shadow-reposo)]"
          >
            <div class="relative aspect-[16/10] bg-[#0A1929] overflow-hidden">
              <img v-if="curso.imagen_url" :src="curso.imagen_url" :alt="curso.titulo" class="h-full w-full object-cover" />
              <div v-else class="trama-rombos flex h-full w-full items-center justify-center">
                <SelloTejido color="gold" :size="44" />
              </div>
              <span class="absolute left-3 top-3 rounded-[4px] bg-white px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0A2540]">
                {{ curso.modalidad }}
              </span>
            </div>
            <div class="flex flex-1 flex-col p-6 space-y-3">
              <h2 class="font-heading text-lg font-bold text-[#0A2540]">
                <Link :href="`/educacion/cursos/${curso.slug}`" class="hover:text-[#153A59] hover:underline">{{ curso.titulo }}</Link>
              </h2>
              <p class="text-sm text-[#44546A] flex-1">{{ curso.resumen }}</p>
              <div class="border-t border-[#D5DCE5] pt-3 space-y-1.5 text-xs text-[#44546A]">
                <p v-if="curso.inicio" class="flex items-center gap-2"><Calendar class="h-3.5 w-3.5 text-[#856424]" /> Inicio: {{ curso.inicio }}</p>
                <p v-if="curso.duracion" class="flex items-center gap-2"><Clock class="h-3.5 w-3.5 text-[#856424]" /> Duración: {{ curso.duracion }}</p>
                <p v-if="curso.certificacion" class="flex items-center gap-2"><Award class="h-3.5 w-3.5 text-[#856424]" /> {{ curso.certificacion }}</p>
              </div>
              <div class="mt-2 grid grid-cols-2 gap-2">
                <Link
                  :href="`/educacion/cursos/${curso.slug}`"
                  class="inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-[#0A2540]/25 px-3 py-2.5 text-xs font-semibold text-[#0A2540] hover:bg-[#EEF1F5]"
                >
                  Ver temario <ArrowRight class="h-3.5 w-3.5" />
                </Link>
                <a
                  :href="enlaceWhatsapp('51972021374', `Hola, deseo información sobre el curso: ${curso.titulo}`)"
                  target="_blank"
                  rel="noopener"
                  class="inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#0A2540] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#153A59]"
                >
                  <MessageCircle class="h-3.5 w-3.5" /> Consultar
                </a>
              </div>
            </div>
          </article>
        </div>

        <div v-else class="rounded-[6px] border border-[#D5DCE5] bg-[#EEF1F5] p-12 text-center space-y-2">
          <p class="font-heading text-lg font-bold text-[#0A2540]">No hay cursos publicados en esta modalidad</p>
          <p class="text-sm text-[#44546A]">Prueba otra modalidad o escríbenos para conocer próximas aperturas.</p>
        </div>
      </div>
    </section>
  </SitioLayout>
</template>
