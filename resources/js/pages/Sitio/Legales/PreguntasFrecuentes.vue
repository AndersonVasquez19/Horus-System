<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import SitioLayout from '@/layouts/SitioLayout.vue';
import SelloTejido from '@/components/sitio/SelloTejido.vue';

const faqs = [
  { p: '¿Cómo me matriculo en un curso?', r: 'Puedes consultar los cursos vigentes en nuestra web y coordinar tu inscripción directamente por WhatsApp al +51 972 021 374.' },
  { p: '¿Entregan certificado?', r: 'Sí, emitimos certificados físicos y digitales con código QR de verificación en línea.' },
  { p: '¿Qué modalidades ofrecen?', r: 'Contamos con cursos presenciales en Cajamarca, virtuales y semipresenciales según cada convocatoria.' },
  { p: '¿Cuáles son los medios de pago?', r: 'Aceptamos transferencias bancarias, Yape, Plin, tarjetas (POS) y efectivo en sede.' },
  { p: '¿Cómo verifico un certificado?', r: 'Escanea el código QR del certificado o ingresa a /verificar/CODIGO desde tu navegador.' },
];
</script>

<template>
  <Head title="Preguntas frecuentes" />
  <SitioLayout>
    <section class="superficie-clara bg-white py-20 lg:py-24">
      <div class="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div class="space-y-3">
          <SelloTejido color="ink" :size="28" />
          <h1 class="font-heading text-4xl font-extrabold text-[#0A2540]">Preguntas frecuentes</h1>
        </div>
        <div class="divide-y divide-[#D5DCE5] border-t-2 border-b border-[#0A2540]">
          <details v-for="item in faqs" :key="item.p" class="py-5 group">
            <summary class="cursor-pointer font-heading text-base font-bold text-[#0A2540] list-none flex justify-between items-center">
              {{ item.p }}
              <span class="text-[#C9A961] text-xl leading-none">+</span>
            </summary>
            <p class="mt-3 text-sm text-[#44546A] leading-relaxed">{{ item.r }}</p>
          </details>
        </div>
      </div>
    </section>
  </SitioLayout>
</template>
