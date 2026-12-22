<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';
import { enlaceWhatsapp } from '@/lib/formato';

const areas = [
  { titulo: 'Asesoramiento educativo', desc: 'Acompañamiento metodológico en tesis, proyectos de investigación y trámites académicos.', img: '/images/asesoramiento/asesoramiento-educativo.jpg' },
  { titulo: 'Asesoramiento empresarial', desc: 'Orientación para emprender, formalizar y hacer crecer tu negocio o proyecto.', img: '/images/asesoramiento/asesoramiento-empresarial.jpg' },
  { titulo: 'Asesoramiento legal', desc: 'Orientación jurídica inicial para personas naturales y empresas.', img: '/images/asesoramiento/asesoramiento-legal.jpg' },
];
</script>

<template>
  <Head title="Asesoramiento" />
  <SitioLayout>
    <section class="superficie-clara bg-white py-20 lg:py-24">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div class="max-w-3xl space-y-4">
          <SelloTejido color="ink" :size="32" />
          <h1 class="font-heading text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[#0A2540]">Asesoramiento</h1>
          <p class="text-lg text-[#44546A]">Orientación especializada en hasta 48 horas hábiles.</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <article v-for="a in areas" :key="a.titulo" class="rounded-[6px] border border-[#D5DCE5] overflow-hidden bg-white shadow-[var(--shadow-reposo)]">
            <div class="aspect-[16/10] bg-[#EEF1F5] overflow-hidden">
              <img :src="a.img" :alt="a.titulo" class="h-full w-full object-cover" />
            </div>
            <div class="p-6 space-y-2">
              <h2 class="font-heading text-lg font-bold text-[#0A2540]">{{ a.titulo }}</h2>
              <p class="text-sm text-[#44546A]">{{ a.desc }}</p>
            </div>
          </article>
        </div>
        <div>
          <a
            :href="enlaceWhatsapp('51972021374', 'Hola, deseo solicitar asesoramiento')"
            target="_blank"
            rel="noopener"
            class="inline-flex rounded-[6px] bg-[#0A2540] px-6 py-3 text-sm font-semibold text-white hover:bg-[#153A59]"
          >
            Consultar por WhatsApp
          </a>
        </div>
      </div>
    </section>
  </SitioLayout>
</template>
