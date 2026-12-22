<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';

const equipo = [
  { nombre: 'Marco Alvarez', cargo: 'Dirección General', foto: '/images/somos/marco2.jpeg' },
  { nombre: 'Mónica Monzón', cargo: 'Área de Salud y Capacitación', foto: '/images/somos/monica.jpeg' },
  { nombre: 'Milagros Villegas', cargo: 'Secretaría Académica', foto: '/images/somos/milagros.jpeg' },
];
</script>

<template>
  <Head title="Quiénes somos" />
  <SitioLayout>
    <section class="superficie-clara bg-white py-20 lg:py-24">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div class="max-w-3xl space-y-4">
          <SelloTejido color="ink" :size="32" />
          <h1 class="font-heading text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[#0A2540]">Quiénes somos</h1>
          <p class="text-lg text-[#44546A] leading-relaxed">
            Horus Group SRL es una empresa cajamarquina dedicada a la formación profesional, capacitaciones y asesoramiento educativo, empresarial y legal, con certificaciones verificables y convenios con colegios profesionales.
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div class="rounded-[6px] border border-[#D5DCE5] bg-[#EEF1F5] p-8 space-y-3">
            <h2 class="font-heading text-2xl font-bold text-[#0A2540]">Misión</h2>
            <p class="text-[#44546A] leading-relaxed">Brindar educación práctica y accesible que fortalezca las competencias de estudiantes, profesionales y organizaciones en Cajamarca y todo el Perú.</p>
          </div>
          <div class="rounded-[6px] border border-[#D5DCE5] bg-[#EEF1F5] p-8 space-y-3">
            <h2 class="font-heading text-2xl font-bold text-[#0A2540]">Visión</h2>
            <p class="text-[#44546A] leading-relaxed">Consolidarnos como un referente regional de formación continua, destacando por la seriedad académica, la cercanía y el respaldo institucional.</p>
          </div>
        </div>

        <div class="space-y-6">
          <h2 class="font-heading text-2xl sm:text-3xl font-extrabold text-[#0A2540]">Nuestro equipo</h2>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <article v-for="m in equipo" :key="m.nombre" class="rounded-[6px] border border-[#D5DCE5] overflow-hidden bg-white shadow-[var(--shadow-reposo)]">
              <div class="aspect-square bg-[#EEF1F5] overflow-hidden">
                <img :src="m.foto" :alt="m.nombre" class="h-full w-full object-cover object-top" />
              </div>
              <div class="listas-fina" />
              <div class="p-5">
                <p class="font-heading text-base font-bold text-[#0A2540]">{{ m.nombre }}</p>
                <p class="text-sm text-[#44546A]">{{ m.cargo }}</p>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  </SitioLayout>
</template>
