<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';
import { enlaceWhatsapp } from '@/lib/formato';

const programas = [
  { titulo: 'Capacitaciones empresariales', desc: 'Programas prácticos diseñados para fortalecer competencias clave en tu equipo.', img: '/images/capacitaciones/capacitaciones-empresariales.jpg' },
  { titulo: 'Formación personalizada', desc: 'Contenidos adaptados a los objetivos específicos de tu organización o grupo.', img: '/images/capacitaciones/formacion-personalizada.jpg' },
  { titulo: 'Convenios institucionales', desc: 'Beneficios y programas conjuntos con colegios profesionales e institutos.', img: '/images/capacitaciones/convenios-institucionales.jpg' },
  { titulo: 'Certificaciones profesionales', desc: 'Certificación física y digital con código de verificación en línea.', img: '/images/capacitaciones/certificaciones-profesionales.jpg' },
];
</script>

<template>
  <Head title="Capacitaciones" />
  <SitioLayout>
    <section class="superficie-clara bg-white py-20 lg:py-24">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div class="max-w-3xl space-y-4">
          <SelloTejido color="ink" :size="32" />
          <h1 class="font-heading text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[#0A2540]">Capacitaciones</h1>
          <p class="text-lg text-[#44546A]">Impulsamos el desempeño de profesionales y organizaciones con programas teórico-prácticos.</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <article v-for="p in programas" :key="p.titulo" class="rounded-[6px] border border-[#D5DCE5] overflow-hidden bg-white shadow-[var(--shadow-reposo)]">
            <div class="aspect-[16/9] bg-[#EEF1F5] overflow-hidden">
              <img :src="p.img" :alt="p.titulo" class="h-full w-full object-cover" />
            </div>
            <div class="p-6 space-y-2">
              <h2 class="font-heading text-xl font-bold text-[#0A2540]">{{ p.titulo }}</h2>
              <p class="text-sm text-[#44546A]">{{ p.desc }}</p>
            </div>
          </article>
        </div>
        <div>
          <a
            :href="enlaceWhatsapp('51972021374', 'Hola, deseo coordinar una capacitación para mi equipo')"
            target="_blank"
            rel="noopener"
            class="inline-flex rounded-[6px] bg-[#0A2540] px-6 py-3 text-sm font-semibold text-white hover:bg-[#153A59]"
          >
            Solicitar propuesta por WhatsApp
          </a>
        </div>
      </div>
    </section>
  </SitioLayout>
</template>
