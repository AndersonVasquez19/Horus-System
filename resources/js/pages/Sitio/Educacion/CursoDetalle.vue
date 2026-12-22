<script setup lang="ts">
import { computed } from 'vue';
import { Head, Link } from '@inertiajs/vue3';
import { ArrowLeft, Calendar, Clock, Award, MessageCircle, CheckCircle2, ArrowRight } from 'lucide-vue-next';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';
import FranjaManta from '@/components/sitio/FranjaManta.vue';
import { enlaceWhatsapp, formatoFecha } from '@/lib/formato';

const props = defineProps<{
  curso: {
    slug: string;
    titulo: string;
    resumen: string;
    descripcion: string;
    modalidad: string;
    duracion: string;
    inicio: string | null;
    horario: string | null;
    certificacion: string;
    temario: string | null;
    imagen_url: string | null;
    vigente_hasta: string | null;
  };
  ediciones: Array<{
    codigo: string;
    nombre: string;
    modalidad: string;
    estado: string;
    fecha_inicio: string;
    fecha_fin: string;
    cupos_disponibles: number;
  }>;
}>();

const temas = computed(() =>
  (props.curso.temario || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
);
</script>

<template>
  <Head>
    <title>{{ curso.titulo }} — Horus Group SRL</title>
    <meta name="description" :content="curso.resumen || curso.descripcion" />
    <meta property="og:title" :content="curso.titulo" />
    <meta property="og:description" :content="curso.resumen || curso.descripcion" />
  </Head>

  <SitioLayout>
    <section class="superficie-clara bg-white py-14 lg:py-20">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <Link href="/educacion/cursos" class="inline-flex items-center gap-1.5 text-sm font-medium text-[#44546A] hover:text-[#0A2540]">
          <ArrowLeft class="h-4 w-4" /> Volver al catálogo
        </Link>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div class="lg:col-span-7 space-y-6">
            <div class="space-y-3">
              <span class="inline-block rounded-[4px] border border-[#C9A961] bg-[#E8DCC4]/40 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#0A2540]">
                {{ curso.modalidad }}
              </span>
              <h1 class="font-heading text-[clamp(2rem,4vw,3.1rem)] font-extrabold leading-[1.08] tracking-[-0.03em] text-[#0A2540]">
                {{ curso.titulo }}
              </h1>
              <p class="text-base sm:text-lg text-[#44546A] leading-relaxed">{{ curso.resumen }}</p>
            </div>

            <div class="overflow-hidden rounded-[6px] border border-[#D5DCE5] bg-[#0A1929] aspect-[16/9]">
              <img v-if="curso.imagen_url" :src="curso.imagen_url" :alt="curso.titulo" class="h-full w-full object-cover" />
              <div v-else class="trama-rombos flex h-full w-full items-center justify-center">
                <SelloTejido color="gold" :size="56" />
              </div>
            </div>

            <div class="space-y-3">
              <h2 class="font-heading text-xl font-bold text-[#0A2540]">Acerca del programa</h2>
              <p class="text-sm sm:text-base text-[#44546A] whitespace-pre-line leading-relaxed">{{ curso.descripcion }}</p>
            </div>

            <div v-if="temas.length > 0" class="rounded-[6px] border border-[#D5DCE5] bg-[#EEF1F5] p-6 space-y-4">
              <h2 class="font-heading text-lg font-bold text-[#0A2540]">Temario del curso</h2>
              <ul class="space-y-2.5">
                <li v-for="(tema, i) in temas" :key="i" class="flex items-start gap-2.5 text-sm text-[#0A2540]">
                  <CheckCircle2 class="h-4 w-4 shrink-0 text-[#856424] mt-0.5" />
                  <span>{{ tema }}</span>
                </li>
              </ul>
            </div>
          </div>

          <aside class="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
            <div class="rounded-[6px] border border-[#D5DCE5] bg-white p-6 shadow-[var(--shadow-reposo)] space-y-5">
              <div class="listas-fina" />
              <div class="space-y-3 text-sm text-[#0A2540]">
                <p class="flex items-center gap-2.5"><Clock class="h-4 w-4 text-[#856424] shrink-0" /> <span><strong>Duración:</strong> {{ curso.duracion }}</span></p>
                <p v-if="curso.inicio" class="flex items-center gap-2.5"><Calendar class="h-4 w-4 text-[#856424] shrink-0" /> <span><strong>Inicio:</strong> {{ curso.inicio }}</span></p>
                <p v-if="curso.horario" class="flex items-center gap-2.5"><Calendar class="h-4 w-4 text-[#856424] shrink-0" /> <span><strong>Horario:</strong> {{ curso.horario }}</span></p>
                <p class="flex items-center gap-2.5"><Award class="h-4 w-4 text-[#856424] shrink-0" /> <span>{{ curso.certificacion }}</span></p>
              </div>

              <a
                :href="enlaceWhatsapp('51972021374', `Hola, deseo inscribirme en el curso: ${curso.titulo}`)"
                target="_blank"
                rel="noopener"
                class="w-full inline-flex items-center justify-center gap-2 rounded-[6px] bg-[#0A2540] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#153A59] transition-colors"
              >
                <MessageCircle class="h-4 w-4 text-[#C9A961]" /> Solicitar inscripción por WhatsApp
              </a>
            </div>

            <div v-if="ediciones.length > 0" class="rounded-[6px] border border-[#D5DCE5] bg-[#0A1929] text-white overflow-hidden">
              <FranjaManta />
              <div class="p-6 space-y-4">
                <h3 class="font-heading text-base font-bold">Próximas ediciones abiertas</h3>
                <div class="divide-y divide-white/15">
                  <Link
                    v-for="ed in ediciones"
                    :key="ed.codigo"
                    :href="`/edicion/${ed.codigo}`"
                    class="flex items-center justify-between gap-3 py-3 group"
                  >
                    <div class="min-w-0">
                      <p class="text-sm font-semibold text-white group-hover:text-[#C9A961] transition-colors truncate">{{ ed.nombre }}</p>
                      <p class="text-xs text-[#BFCBDA]">{{ formatoFecha(ed.fecha_inicio) }} · <span class="capitalize">{{ ed.modalidad }}</span> · {{ ed.cupos_disponibles }} cupo(s)</p>
                    </div>
                    <ArrowRight class="h-4 w-4 text-[#C9A961] shrink-0" />
                  </Link>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  </SitioLayout>
</template>
