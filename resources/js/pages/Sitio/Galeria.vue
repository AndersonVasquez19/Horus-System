<script setup lang="ts">
import { ref } from 'vue';
import { Head } from '@inertiajs/vue3';
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogClose, DialogTitle } from 'reka-ui';
import { X } from 'lucide-vue-next';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';

const fotos = [
  { src: '/images/galeria/capacitaciones/imagen 1.jpg', categoria: 'Capacitaciones' },
  { src: '/images/galeria/capacitaciones/imagen 3.jpg', categoria: 'Capacitaciones' },
  { src: '/images/galeria/colegio de enfermeros/imagen 1.jpg', categoria: 'Colegio de Enfermeros' },
  { src: '/images/galeria/colegio de enfermeros/imagen 3.jpg', categoria: 'Colegio de Enfermeros' },
  { src: '/images/galeria/colegio de abogados/imagen 1.jpg', categoria: 'Colegio de Abogados' },
  { src: '/images/galeria/ISAM/imagen 1.jpg', categoria: 'ISAM' },
  { src: '/images/galeria/practicas de primeros auxilios/imagen 1.jpg', categoria: 'Primeros Auxilios' },
  { src: '/images/galeria/practicas de primeros auxilios/imagen 3.jpg', categoria: 'Primeros Auxilios' },
];

const seleccion = ref<{ src: string; categoria: string } | null>(null);
</script>

<template>
  <Head title="Galería" />
  <SitioLayout>
    <section class="superficie-clara bg-white py-20 lg:py-24">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <div class="space-y-4">
          <SelloTejido color="ink" :size="32" />
          <h1 class="font-heading text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[#0A2540]">Galería</h1>
          <p class="text-[#44546A]">Momentos de nuestras capacitaciones, convenios y certificaciones.</p>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <button
            v-for="foto in fotos"
            :key="foto.src"
            type="button"
            class="group overflow-hidden rounded-[6px] border border-[#D5DCE5] bg-[#EEF1F5] text-left cursor-pointer"
            @click="seleccion = foto"
          >
            <div class="aspect-[4/3] overflow-hidden">
              <img :src="foto.src" :alt="foto.categoria" class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            </div>
            <p class="px-3 py-2 text-xs font-semibold text-[#0A2540]">{{ foto.categoria }}</p>
          </button>
        </div>
      </div>
    </section>

    <DialogRoot :open="seleccion !== null" @update:open="if (!$event) seleccion = null;">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-50 bg-[#0A1929]/80" />
        <DialogContent class="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 rounded-[6px] bg-[#0A1929] p-3 text-white">
          <div class="flex items-center justify-between mb-2 px-1">
            <DialogTitle class="text-sm font-semibold">{{ seleccion?.categoria }}</DialogTitle>
            <DialogClose class="p-1.5 rounded hover:bg-white/10 cursor-pointer" aria-label="Cerrar imagen"><X class="h-5 w-5" /></DialogClose>
          </div>
          <img v-if="seleccion" :src="seleccion.src" :alt="seleccion.categoria" class="w-full max-h-[75vh] object-contain rounded-[4px]" />
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </SitioLayout>
</template>
